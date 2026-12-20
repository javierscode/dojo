import type * as Api from "@dojo/api-schema";
import {
  type DojoId,
  type DojoTopic,
  type Effort,
  type ModelId,
  QueuedMessageId,
  Seq,
  type Turn,
} from "@dojo/api-schema";
import {
  Array,
  type Cause,
  Context,
  DateTime,
  Effect,
  Exit,
  Layer,
  Option,
  Ref,
  Scope,
  Semaphore,
  Stream,
} from "effect";
import { type Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import {
  TranscriptEntry,
  type TranscriptEvent,
} from "../../../domain/entities/transcript-entry.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import {
  type ProviderEvent,
  type ProviderSession,
  ProviderRepository,
  type TutorMessage,
} from "../../../domain/repositories/provider.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { label } from "../../../domain/services/tool-activity-label.service";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import type { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import { MessageAlreadySentException } from "../../exceptions/session/message-already-sent.exception";
import { TutorNotWorkingException } from "../../exceptions/session/tutor-not-working.exception";
import teachPrompt from "./teach.prompt.md?raw";

/** Owns each Dojo's live session, which outlives the request that opened it. */
export class SessionSupervisor extends Context.Service<
  SessionSupervisor,
  {
    /** Opens the Dojo's first session and sends the kickoff. */
    readonly start: (dojo: Dojo) => Effect.Effect<void, InfrastructureException>;
    /**
     * Sends the learner's message on their turn, or queues it while the tutor works; the queue
     * goes, in order and as one turn, when the tutor's turn ends.
     */
    readonly send: (
      id: DojoId,
      message: TutorMessage,
    ) => Effect.Effect<SendOutcome, InfrastructureException>;
    /** Drops a queued message before it goes. */
    readonly deleteQueued: (
      id: DojoId,
      messageId: QueuedMessageId,
    ) => Effect.Effect<void, MessageAlreadySentException | InfrastructureException>;
    /** Interrupts the tutor's turn; what it wrote stays, and the queue goes at once. */
    readonly stop: (
      id: DojoId,
    ) => Effect.Effect<void, TutorNotWorkingException | InfrastructureException>;
    /** The learner's, unless the Dojo has a live session whose tutor is working. */
    readonly turn: (id: DojoId) => Effect.Effect<Turn>;
    /** Moves the Dojo's live session, if it has one, to the model and effort from its next turn. */
    readonly setModelAndEffort: (
      id: DojoId,
      model: ModelId,
      effort: Option.Option<Effort>,
    ) => Effect.Effect<void, InfrastructureException>;
  }
>()("server/application/supervisors/session/SessionSupervisor") {}

/** A message that went to the tutor, with the Dojo's `seq` after it, or one that waits. */
export type SendOutcome =
  | { readonly _tag: "Sent"; readonly seq: Seq }
  | { readonly _tag: "Queued"; readonly id: QueuedMessageId };

interface Live {
  readonly sessionId: SessionId;
  readonly root: string;
  readonly session: ProviderSession;
  readonly scope: Scope.Closeable;
  // One writer at a time, so each event takes the next seq and lands in order.
  readonly lock: Semaphore.Semaphore;
  readonly turn: Turn;
  readonly seq: Seq;
  // What the learner sent during the tutor's turn, in order, until that turn ends.
  readonly queue: ReadonlyArray<{ readonly id: QueuedMessageId; readonly message: TutorMessage }>;
}

export const layer = Layer.effect(
  SessionSupervisor,
  Effect.gen(function* () {
    const provider = yield* ProviderRepository;
    const dojos = yield* DojoRepository;
    const connections = yield* ConnectionRepository;
    const transcripts = yield* TranscriptRepository;
    const clientEvents = yield* ClientEventRepository;
    const lives = yield* Ref.make<ReadonlyMap<DojoId, Live>>(new Map());

    yield* Effect.addFinalizer(() =>
      Effect.flatMap(Ref.get(lives), (current) =>
        Effect.forEach(current.values(), (live) => Scope.close(live.scope, Exit.void), {
          discard: true,
        }),
      ),
    );

    const liveOf = (id: DojoId) =>
      Effect.flatMap(Ref.get(lives), (current) =>
        Effect.fromOption(Option.fromUndefinedOr(current.get(id))).pipe(
          // Plan 04 resumes a Dojo's session after a restart; until then it has none to send to.
          Effect.mapError(
            () =>
              new InfrastructureException({ cause: new Error("The Dojo has no live session.") }),
          ),
        ),
      );

    const updateLive = (id: DojoId, update: (live: Live) => Live) =>
      Ref.update(lives, (current) => {
        const live = current.get(id);
        return live === undefined ? current : new Map(current).set(id, update(live));
      });

    // Callers hold the Dojo's lock.
    const record = Effect.fn("SessionSupervisor.record")(function* (
      id: DojoId,
      event: TranscriptEvent,
    ) {
      const live = yield* liveOf(id);
      const entry = new TranscriptEntry({
        seq: Seq.make(live.seq + 1),
        at: yield* DateTime.now,
        event,
      });
      yield* transcripts.append(id, live.sessionId, entry);
      yield* updateLive(id, (current) => ({
        ...current,
        seq: entry.seq,
        turn: event._tag === "TurnChanged" ? event.turn : current.turn,
      }));
      yield* clientEvents.publish("dojo", toClientEvent(id, entry));
      return entry.seq;
    });

    // Callers hold the Dojo's lock. The queue leaves only once it went, so a failed send keeps it
    // for the next turn's end.
    const sendQueue = Effect.fn("SessionSupervisor.sendQueue")(function* (id: DojoId) {
      const { queue, session } = yield* liveOf(id);
      if (!Array.isReadonlyArrayNonEmpty(queue)) return;
      yield* session.send(Array.map(queue, (queued) => queued.message));
      yield* updateLive(id, (live) => ({ ...live, queue: [] }));
      for (const queued of queue) yield* record(id, { _tag: "QueuedMessageSent", id: queued.id });
      yield* record(id, { _tag: "TurnChanged", turn: "tutor" });
    });

    const recordNativeId = Effect.fn("SessionSupervisor.recordNativeId")(function* (
      id: DojoId,
      sessionId: SessionId,
      nativeId: SessionNativeId,
    ) {
      const dojo = yield* dojos.get(id);
      if (Option.isNone(dojo)) return;
      yield* dojos.save(
        dojo.value.withLiveSession(
          new LiveSession({ id: sessionId, nativeId: Option.some(nativeId) }),
        ),
      );
    });

    const consume = (id: DojoId, live: Live) =>
      live.session.events.pipe(
        Stream.runForEach((event) =>
          Option.match(toTranscriptEvent(live.root, event), {
            onNone: () => Effect.void,
            onSome: (transcriptEvent) =>
              Effect.gen(function* () {
                if (event._tag === "SessionStarted")
                  yield* recordNativeId(id, live.sessionId, event.nativeId);
                yield* record(id, transcriptEvent);
                if (event._tag === "TurnEnded") yield* sendQueue(id);
              }).pipe(
                Semaphore.withPermit(live.lock),
                // Plan 04 turns failures into the chat's own lines; until then one lost event
                // must not stop the ones after it.
                Effect.catchCause((cause) =>
                  Effect.logError("Recording a tutor event failed", cause),
                ),
              ),
          }),
        ),
        Effect.catchCause((cause) => Effect.logError("The tutor's session failed", cause)),
      );

    const start = Effect.fn("SessionSupervisor.start")(function* (dojo: Dojo) {
      const connection = yield* connections.get;
      const credentials = yield* Effect.fromOption(connection.credentials).pipe(
        Effect.mapError(
          () => new InfrastructureException({ cause: new Error("No connection is in use.") }),
        ),
      );
      const today = yield* DateTime.now;
      // The session lives in a scope of its own, so it outlives the request that opened it.
      const scope = yield* Scope.make();
      const root = dojos.folder(dojo.id);
      yield* Effect.gen(function* () {
        const session = yield* provider
          .open({
            cwd: root,
            credentials,
            systemPrompt: teachPrompt,
            model: dojo.model,
            effort: dojo.effort,
            resume: Option.none(),
          })
          .pipe(Scope.provide(scope));
        const sessionId = SessionId.make(crypto.randomUUID());
        yield* dojos.save(
          dojo.withLiveSession(new LiveSession({ id: sessionId, nativeId: Option.none() })),
        );
        yield* session.send([{ text: kickoff(today, dojo.topic) }]);
        const live: Live = {
          sessionId,
          root,
          session,
          scope,
          lock: yield* Semaphore.make(1),
          turn: "tutor",
          seq: Seq.make(0),
          queue: [],
        };
        yield* Ref.update(lives, (current) => new Map(current).set(dojo.id, live));
        yield* Effect.forkIn(consume(dojo.id, live), scope);
      }).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))));
    });

    const send = Effect.fn("SessionSupervisor.send")(function* (id: DojoId, message: TutorMessage) {
      const { lock, session } = yield* liveOf(id);
      return yield* Effect.gen(function* () {
        // Read again under the lock: the tutor's events may have moved the turn meanwhile.
        if ((yield* liveOf(id)).turn === "tutor") {
          const queuedId = QueuedMessageId.make(crypto.randomUUID());
          yield* record(id, { _tag: "MessageQueued", id: queuedId, text: message.text });
          yield* updateLive(id, (live) => ({
            ...live,
            queue: [...live.queue, { id: queuedId, message }],
          }));
          return { _tag: "Queued", id: queuedId } satisfies SendOutcome;
        }
        yield* session.send([message]);
        yield* record(id, { _tag: "LearnerMessage", text: message.text });
        const seq = yield* record(id, { _tag: "TurnChanged", turn: "tutor" });
        return { _tag: "Sent", seq } satisfies SendOutcome;
      }).pipe(Semaphore.withPermit(lock));
    });

    const deleteQueued = Effect.fn("SessionSupervisor.deleteQueued")(function* (
      id: DojoId,
      messageId: QueuedMessageId,
    ) {
      const { lock } = yield* liveOf(id);
      yield* Effect.gen(function* () {
        const { queue } = yield* liveOf(id);
        if (!queue.some((queued) => queued.id === messageId))
          return yield* new MessageAlreadySentException();
        yield* record(id, { _tag: "QueuedMessageDeleted", id: messageId });
        yield* updateLive(id, (live) => ({
          ...live,
          queue: live.queue.filter((queued) => queued.id !== messageId),
        }));
      }).pipe(Semaphore.withPermit(lock));
    });

    // Without the lock: the CLI may take a while to answer, and the events it still streams
    // meanwhile need the lock to be recorded.
    const stop = Effect.fn("SessionSupervisor.stop")(function* (id: DojoId) {
      const live = (yield* Ref.get(lives)).get(id);
      if (live === undefined || live.turn !== "tutor") return yield* new TutorNotWorkingException();
      yield* live.session.interrupt;
    });

    // A message still queued when the app quit never went, and the restarted app cannot send it,
    // so its transcript says it was dropped.
    const dropLeftOverQueue = Effect.fn("SessionSupervisor.dropLeftOverQueue")(function* (
      dojo: Dojo,
    ) {
      if (Option.isNone(dojo.liveSession)) return;
      const sessionId = dojo.liveSession.value.id;
      const entries = yield* transcripts.read(dojo.id, sessionId);
      let seq = entries.at(-1)?.seq ?? Seq.make(0);
      for (const queuedId of stillQueued(entries)) {
        seq = Seq.make(seq + 1);
        yield* transcripts.append(
          dojo.id,
          sessionId,
          new TranscriptEntry({
            seq,
            at: yield* DateTime.now,
            event: { _tag: "QueuedMessageDeleted", id: queuedId },
          }),
        );
      }
    });

    // A Dojo that cannot be read must keep neither the app from starting nor the others' queues.
    const dropFailed = (cause: Cause.Cause<unknown>) =>
      Effect.logError("Dropping a queue left over failed", cause);
    yield* dojos.list.pipe(
      Effect.flatMap((all) =>
        Effect.forEach(all, (dojo) => dropLeftOverQueue(dojo).pipe(Effect.catchCause(dropFailed)), {
          discard: true,
        }),
      ),
      Effect.catchCause(dropFailed),
    );

    return SessionSupervisor.of({
      start,
      send,
      deleteQueued,
      stop,
      turn: (id) => Effect.map(Ref.get(lives), (current) => current.get(id)?.turn ?? "learner"),
      setModelAndEffort: (id, model, effort) =>
        Effect.flatMap(Ref.get(lives), (current) => {
          const live = current.get(id);
          return live === undefined
            ? Effect.void
            : live.session.setModel(model).pipe(Effect.andThen(live.session.setEffort(effort)));
        }),
    });
  }),
);

function kickoff(now: DateTime.Utc, topic: DojoTopic): string {
  const today = DateTime.formatIsoDate(DateTime.setZone(now, DateTime.zoneMakeLocal()));
  return [
    `Today is ${today}. This is the learner's first session, so there are no earlier lessons.`,
    `The learner wants to learn: ${topic}`,
  ].join("\n");
}

function stillQueued(entries: ReadonlyArray<TranscriptEntry>): ReadonlyArray<QueuedMessageId> {
  const queued = new Set<QueuedMessageId>();
  for (const { event } of entries) {
    if (event._tag === "MessageQueued") queued.add(event.id);
    else if (event._tag === "QueuedMessageSent" || event._tag === "QueuedMessageDeleted")
      queued.delete(event.id);
  }
  return [...queued];
}

function toTranscriptEvent(root: string, event: ProviderEvent): Option.Option<TranscriptEvent> {
  switch (event._tag) {
    case "SessionStarted":
      return Option.some({ _tag: "SessionStarted", nativeId: event.nativeId });
    case "TextDelta":
      return Option.some({ _tag: "TutorTextDelta", text: event.text });
    case "TurnEnded":
      return Option.some({ _tag: "TurnChanged", turn: "learner" });
    case "ToolActivity":
      return Option.map(
        label({ root, tool: event.tool, input: event.input, status: event.status }),
        (text) => ({
          _tag: "ToolActivity",
          id: event.toolUseId,
          label: text,
          status: event.status,
        }),
      );
  }
}

// The client needs no native id: it only names the session to the provider.
function toClientEvent(dojoId: DojoId, { seq, event }: TranscriptEntry): Api.DojoEventDto {
  switch (event._tag) {
    case "SessionStarted":
      return { _tag: "SessionStarted", dojoId, seq };
    case "LearnerMessage":
      return { _tag: "LearnerMessage", dojoId, seq, text: event.text };
    case "TutorTextDelta":
      return { _tag: "TutorTextDelta", dojoId, seq, text: event.text };
    case "TurnChanged":
      return { _tag: "TurnChanged", dojoId, seq, turn: event.turn };
    case "ToolActivity":
      return {
        _tag: "ToolActivityChanged",
        dojoId,
        seq,
        id: event.id,
        label: event.label,
        status: event.status,
      };
    case "MessageQueued":
    case "QueuedMessageSent":
    case "QueuedMessageDeleted":
      return { ...event, dojoId, seq };
  }
}
