import type * as Api from "@dojo/api-schema";
import {
  type DojoId,
  type DojoTopic,
  type Effort,
  type ModelId,
  Seq,
  type Turn,
} from "@dojo/api-schema";
import {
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
import { TutorStillWorkingException } from "../../exceptions/session/tutor-still-working.exception";
import teachPrompt from "./teach.prompt.md?raw";

/** Owns each Dojo's live session, which outlives the request that opened it. */
export class SessionSupervisor extends Context.Service<
  SessionSupervisor,
  {
    /** Opens the Dojo's first session and sends the kickoff. */
    readonly start: (dojo: Dojo) => Effect.Effect<void, InfrastructureException>;
    /** Sends the learner's message on their turn; gives the Dojo's `seq` after it. */
    readonly send: (
      id: DojoId,
      message: TutorMessage,
    ) => Effect.Effect<Seq, TutorStillWorkingException | InfrastructureException>;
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

interface Live {
  readonly sessionId: SessionId;
  readonly root: string;
  readonly session: ProviderSession;
  readonly scope: Scope.Closeable;
  // One writer at a time, so each event takes the next seq and lands in order.
  readonly lock: Semaphore.Semaphore;
  readonly turn: Turn;
  readonly seq: Seq;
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
      yield* Ref.update(lives, (current) =>
        new Map(current).set(id, {
          ...live,
          seq: entry.seq,
          turn: event._tag === "TurnChanged" ? event.turn : live.turn,
        }),
      );
      yield* clientEvents.publish("dojo", toClientEvent(id, entry));
      return entry.seq;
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
        yield* session.send({ text: kickoff(today, dojo.topic) });
        const live: Live = {
          sessionId,
          root,
          session,
          scope,
          lock: yield* Semaphore.make(1),
          turn: "tutor",
          seq: Seq.make(0),
        };
        yield* Ref.update(lives, (current) => new Map(current).set(dojo.id, live));
        yield* Effect.forkIn(consume(dojo.id, live), scope);
      }).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))));
    });

    const send = Effect.fn("SessionSupervisor.send")(function* (id: DojoId, message: TutorMessage) {
      const { lock, session } = yield* liveOf(id);
      return yield* Effect.gen(function* () {
        // Read again under the lock: the tutor's events may have moved the turn meanwhile.
        if ((yield* liveOf(id)).turn === "tutor") return yield* new TutorStillWorkingException();
        yield* session.send(message);
        yield* record(id, { _tag: "LearnerMessage", text: message.text });
        return yield* record(id, { _tag: "TurnChanged", turn: "tutor" });
      }).pipe(Semaphore.withPermit(lock));
    });

    return SessionSupervisor.of({
      start,
      send,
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
  }
}
