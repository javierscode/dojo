import type * as Api from '@dojo/api-schema'
import {
  type DojoId,
  type DojoTopic,
  type Effort,
  type LessonNumber,
  type ModelId,
  QueuedMessageId,
  Seq,
  SessionId,
  type Turn,
  type TurnFailure,
} from '@dojo/api-schema'
import {
  Array,
  Cause,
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
} from 'effect'

import { DojoArchivedException } from '@/application/exceptions/dojo/dojo-archived.exception'
import { MessageAlreadySentException } from '@/application/exceptions/session/message-already-sent.exception'
import { MessageNotDeletableException } from '@/application/exceptions/session/message-not-deletable.exception'
import { NothingToRetryException } from '@/application/exceptions/session/nothing-to-retry.exception'
import { TutorNotWorkingException } from '@/application/exceptions/session/tutor-not-working.exception'
import { TutorStillWorkingException } from '@/application/exceptions/session/tutor-still-working.exception'
import type { Block } from '@/domain/entities/block.entity'
import { type Dojo, LiveSession } from '@/domain/entities/dojo.entity'
import { TranscriptEntry, type TranscriptEvent } from '@/domain/entities/transcript-entry.entity'
import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { ClientEventRepository } from '@/domain/repositories/client-event.repository'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { LearningRecordRepository } from '@/domain/repositories/learning-record.repository'
import { LessonProgressRepository } from '@/domain/repositories/lesson-progress.repository'
import { McpServerRepository } from '@/domain/repositories/mcp-server.repository'
import { MissionRepository } from '@/domain/repositories/mission.repository'
import {
  type ProviderEvent,
  type ProviderSession,
  ProviderRepository,
  type TutorMessage,
} from '@/domain/repositories/provider.repository'
import { TranscriptRepository } from '@/domain/repositories/transcript.repository'
import { blockView } from '@/domain/services/block-view.service'
import { conversationOf, segmentsOf } from '@/domain/services/conversation.service'
import { dojoFileAt, issuesOf } from '@/domain/services/dojo-file.service'
import { parseDraft } from '@/domain/services/lesson-parser.service'
import { type LessonPath, lessonPathAt } from '@/domain/services/lesson-path.service'
import { missionContract } from '@/domain/services/mission-contract.service'
import { label } from '@/domain/services/tool-activity-label.service'
import { toTutorText } from '@/domain/services/tutor-text.service'
import type { Message } from '@/domain/value-objects/message.vo'
import type { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'

import teachPrompt from './teach.prompt.md?raw'

/** Owns each Dojo's live session, which outlives the request that opened it. */
export class SessionSupervisor extends Context.Service<
  SessionSupervisor,
  {
    /** Opens the Dojo's first session and sends the kickoff. */
    readonly start: (dojo: Dojo) => Effect.Effect<void, CannotOpen>
    /**
     * Closes the Dojo's session and opens the next, on the stored model and effort, with the later
     * kickoff; `lastLesson` is when the learner finished the lesson before.
     */
    readonly startNext: (
      dojo: Dojo,
      lastLesson: DateTime.Utc,
    ) => Effect.Effect<void, DojoArchivedException | TutorStillWorkingException | CannotOpen>
    /**
     * Sends the learner's message on their turn, or queues it while the tutor works; the queue
     * goes, in order and as one turn, when the tutor's turn ends.
     */
    readonly send: (
      id: DojoId,
      message: ChatMessage,
    ) => Effect.Effect<SendOutcome, DojoArchivedException | CannotOpen>
    /** Drops a learner's queued message before it goes; the app's always go. */
    readonly deleteQueued: (
      id: DojoId,
      messageId: QueuedMessageId,
    ) => Effect.Effect<
      void,
      MessageAlreadySentException | MessageNotDeletableException | InfrastructureException
    >
    /** Interrupts the tutor's turn; what it wrote stays, and the queue goes at once. */
    readonly stop: (
      id: DojoId,
    ) => Effect.Effect<void, TutorNotWorkingException | InfrastructureException>
    /**
     * After a failed turn, opens the Dojo's session again by its native id and asks the tutor to
     * continue where it left off.
     */
    readonly retry: (
      id: DojoId,
    ) => Effect.Effect<void, DojoArchivedException | NothingToRetryException | CannotOpen>
    /**
     * Opens the Dojo's session again with the stored connection, model and effort, closing any
     * still open; `resume` names the provider's session to go on with, and `firstMessage`, which
     * the transcript does not show, starts the tutor's turn.
     */
    readonly reopen: (
      id: DojoId,
      options: {
        readonly resume: Option.Option<SessionNativeId>
        readonly firstMessage: Option.Option<TutorMessage>
      },
    ) => Effect.Effect<void, CannotOpen>
    /**
     * Closes the Dojo's session, cutting the tutor's turn as a stop does; the next send reopens it
     * by its native id.
     */
    readonly close: (id: DojoId) => Effect.Effect<void, InfrastructureException>
    /**
     * Sends the app's queued messages, such as a finished lesson's answers, resuming the Dojo's
     * session, when any waits; a send that fails hands the turn back with Try again.
     */
    readonly sendAppQueue: (id: DojoId) => Effect.Effect<void>
    /** How many Dojos' tutors are working now. */
    readonly countWorking: Effect.Effect<number>
    /** The learner's, unless the Dojo has a live session whose tutor is working. */
    readonly turn: (id: DojoId) => Effect.Effect<Turn>
    /** Moves the Dojo's live session, if it has one, to the model and effort from its next turn. */
    readonly setModelAndEffort: (
      id: DojoId,
      model: ModelId,
      effort: Option.Option<Effort>,
    ) => Effect.Effect<void, InfrastructureException>
    /**
     * Moves each live session to the connection now in use: at once on the learner's turn, or once
     * the tutor's turn ends. Each opens again, by its native id, on its next turn.
     */
    readonly connectionChanged: Effect.Effect<void>
    /** The closed blocks of lesson `number`, while the tutor's Write of it streams in this turn. */
    readonly draftBlocks: (
      id: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Option.Option<ReadonlyArray<Block>>>
  }
>()('server/application/supervisors/session/SessionSupervisor') {}

/** What opening a session fails with. */
type CannotOpen = ClaudeCodeUnavailableException | InfrastructureException

/**
 * A message the transcript records as sent to the tutor. One that quotes passages also carries the
 * learner's `segments`, which the chat shows and the tutor never gets.
 */
export interface ChatMessage extends TutorMessage {
  readonly segments?: Message
}

/** A message that went to the tutor, with the Dojo's `seq` after it, or one that waits. */
export type SendOutcome =
  | { readonly _tag: 'Sent'; readonly seq: Seq }
  | { readonly _tag: 'Queued'; readonly id: QueuedMessageId }

interface Opened {
  readonly session: ProviderSession
  readonly scope: Scope.Closeable
}

interface Live {
  readonly sessionId: SessionId
  // One writer at a time, so each event takes the next seq and lands in order.
  readonly lock: Semaphore.Semaphore
  readonly turn: Turn
  readonly seq: Seq
  // What the learner and the app sent during the tutor's turn, in order, until the next turn
  // starts.
  readonly queue: ReadonlyArray<{ readonly id: QueuedMessageId; readonly message: ChatMessage }>
  // None once the session failed or ended, until a send or a retry opens it again.
  readonly open: Option.Option<Opened>
  // The connection changed while the tutor worked, or the learner chose a model on a session whose
  // provider was updated since: the session closes once its turn ends.
  readonly outdated: boolean
  // Some while the open session resumes one the provider has not confirmed yet: the seq it
  // reopened at, and what it was sent since, which a fresh session gets if the resume fails.
  readonly resuming: Option.Option<{
    readonly upTo: Seq
    readonly sent: ReadonlyArray<TutorMessage>
  }>
  // The lesson file the tutor is writing in this turn, as its Write streams.
  readonly draft: Option.Option<Draft>
}

interface Draft {
  readonly lesson: LessonPath
  readonly content: string
  // What the client was last shown, none until the frontmatter closes.
  readonly shown: Option.Option<Api.DraftUpdatedDto>
  // The Write ran, so the file is on disk and the draft stays until it is published.
  readonly written: boolean
}

const NUDGE: TutorMessage = { text: 'Please continue where you left off.' }

const NO_TURN = { lead: [], learner: Option.none<ChatMessage>() }

export const layer = Layer.effect(
  SessionSupervisor,
  Effect.gen(function* () {
    const provider = yield* ProviderRepository
    const dojos = yield* DojoRepository
    const connections = yield* ConnectionRepository
    const transcripts = yield* TranscriptRepository
    const clientEvents = yield* ClientEventRepository
    const learningRecords = yield* LearningRecordRepository
    const progress = yield* LessonProgressRepository
    const missions = yield* MissionRepository
    const mcpServer = yield* McpServerRepository
    const lives = yield* Ref.make<ReadonlyMap<DojoId, Live>>(new Map())

    const liveOf = (id: DojoId) =>
      Effect.flatMap(Ref.get(lives), (current) =>
        Effect.fromOption(Option.fromUndefinedOr(current.get(id))).pipe(
          Effect.mapError(
            () =>
              new InfrastructureException({ cause: new Error('The Dojo has no live session.') }),
          ),
        ),
      )

    const updateLive = (id: DojoId, update: (live: Live) => Live) =>
      Ref.update(lives, (current) => {
        const live = current.get(id)
        return live === undefined ? current : new Map(current).set(id, update(live))
      })

    const notStored = Effect.fail(
      new InfrastructureException({ cause: new Error('The Dojo is not stored.') }),
    )

    const storedDojo = (id: DojoId) =>
      Effect.flatMap(dojos.get(id), (dojo) =>
        Option.match(dojo, { onNone: () => notStored, onSome: Effect.succeed }),
      )

    // Callers hold the Dojo's lock, which archiving takes to close the session after it sets the
    // flag, so nothing sent after the flag reaches the tutor.
    const requireActive = Effect.fn('SessionSupervisor.requireActive')(function* (id: DojoId) {
      if ((yield* storedDojo(id)).archived) return yield* new DojoArchivedException()
    })

    // A Dojo whose session the app has not opened since it launched is read back from its
    // transcript, on the learner's turn. What was still queued when the app quit, the learner's
    // and the app's, waits again and goes with the next turn.
    const loadLive = Effect.fn('SessionSupervisor.loadLive')(function* (id: DojoId) {
      const existing = (yield* Ref.get(lives)).get(id)
      if (existing !== undefined) return existing
      const dojo = yield* storedDojo(id)
      const liveSession = yield* Effect.fromOption(dojo.liveSession).pipe(
        Effect.mapError(
          () => new InfrastructureException({ cause: new Error('The Dojo has no session.') }),
        ),
      )
      const entries = yield* transcripts.read(id, liveSession.id)
      const loaded: Live = {
        sessionId: liveSession.id,
        lock: yield* Semaphore.make(1),
        turn: 'learner',
        seq: entries.at(-1)?.seq ?? Seq.make(0),
        queue: stillQueued(entries).map(({ id, text, segments, lessonFinished }) => ({
          id,
          message: {
            text,
            ...(segments === undefined ? {} : { segments }),
            ...(lessonFinished === undefined ? {} : { lessonFinished }),
          },
        })),
        open: Option.none(),
        outdated: false,
        resuming: Option.none(),
        draft: Option.none(),
      }
      return yield* Ref.modify(lives, (current) => {
        const raced = current.get(id)
        return raced === undefined ? [loaded, new Map(current).set(id, loaded)] : [raced, current]
      })
    })

    // Callers hold the Dojo's lock.
    const record = Effect.fn('SessionSupervisor.record')(function* (
      id: DojoId,
      event: TranscriptEvent,
    ) {
      const live = yield* liveOf(id)
      const entry = new TranscriptEntry({
        seq: Seq.make(live.seq + 1),
        at: yield* DateTime.now,
        event,
      })
      yield* transcripts.append(id, live.sessionId, entry)
      yield* updateLive(id, (current) => ({
        ...current,
        seq: entry.seq,
        turn: event._tag === 'TurnChanged' ? event.turn : current.turn,
      }))
      yield* clientEvents.publish('dojo', toClientEvent(id, entry))
      return entry.seq
    })

    // Callers hold the Dojo's lock. The client reads the file again on this; the transcript keeps
    // no trace of it, so the event carries the seq of the last entry. The first mission that meets
    // its contract is saved before the event goes, so the client reads the Dojo with it.
    const fileWritten = Effect.fn('SessionSupervisor.fileWritten')(function* (
      id: DojoId,
      seq: Seq,
      path: string,
    ) {
      const target = dojoFileAt(dojos.folder(id), path)
      if (Option.isNone(target)) return
      if (target.value.file === 'mission')
        yield* saveMissionOnce(id).pipe(
          Effect.catchCause((cause) => Effect.logError('Saving the mission failed', cause)),
        )
      yield* clientEvents.publish('dojo', {
        _tag: 'DojoFileChanged',
        dojoId: id,
        seq,
        file: target.value.file,
      } satisfies Api.DojoFileChangedDto)
    })

    const saveMissionOnce = Effect.fn('SessionSupervisor.saveMissionOnce')(function* (id: DojoId) {
      if ((yield* storedDojo(id)).missionSaved) return
      const mission = yield* missions.get(id)
      if (!Option.exists(mission, ({ text }) => missionContract(text)._tag === 'Valid')) return
      yield* dojos.update(id, (dojo) => dojo.saveMission())
    })

    // Callers hold the Dojo's lock. The client sees the draft again only when its title or its
    // closed blocks change, not on every delta. The draft is kept before the client hears of it,
    // which may load its custom blocks at once.
    const showDraft = Effect.fn('SessionSupervisor.showDraft')(function* (
      id: DojoId,
      draft: Draft,
    ) {
      const view = draftView(id, draft)
      const changed = Option.isSome(view) && !Option.exists(draft.shown, sameView(view.value))
      yield* updateLive(id, (live) => ({
        ...live,
        draft: Option.some({ ...draft, shown: changed ? view : draft.shown }),
      }))
      if (changed) yield* clientEvents.publish('dojo', view.value)
    })

    // Callers hold the Dojo's lock. A new lesson file takes the place of one never written.
    const draftProgress = Effect.fn('SessionSupervisor.draftProgress')(function* (
      id: DojoId,
      path: string,
      content: string,
    ) {
      const lesson = lessonPathAt(dojos.folder(id), path)
      if (Option.isNone(lesson)) return
      const { draft } = yield* liveOf(id)
      const same = Option.filter(draft, (current) => current.lesson.number === lesson.value.number)
      if (Option.isNone(same)) yield* dropDraft(id)
      yield* showDraft(id, {
        lesson: lesson.value,
        content,
        shown: Option.flatMap(same, (current) => current.shown),
        written: false,
      })
    })

    // Callers hold the Dojo's lock. The Write's input is whole now, so its last prose shows too.
    const draftWritten = Effect.fn('SessionSupervisor.draftWritten')(function* (
      id: DojoId,
      path: string,
    ) {
      const { draft } = yield* liveOf(id)
      const lesson = lessonPathAt(dojos.folder(id), path)
      if (Option.isNone(draft) || Option.isNone(lesson)) return
      if (draft.value.lesson.fileName !== lesson.value.fileName) return
      yield* showDraft(id, { ...draft.value, written: true })
    })

    // Callers hold the Dojo's lock. A draft whose file was never written is gone from the client;
    // a written one stays there until it is published.
    const dropDraft = Effect.fn('SessionSupervisor.dropDraft')(function* (id: DojoId) {
      const { draft } = yield* liveOf(id)
      if (Option.isNone(draft)) return
      yield* updateLive(id, (live) => ({ ...live, draft: Option.none() }))
      if (draft.value.written || Option.isNone(draft.value.shown)) return
      yield* clientEvents.publish('dojo', {
        _tag: 'DraftDropped',
        dojoId: id,
        number: draft.value.lesson.number,
      } satisfies Api.DraftDroppedDto)
    })

    // A failed check must not hold the tutor up, so it lets the file through.
    const validateWrite = (id: DojoId) => (path: string, content: string) =>
      Option.match(dojoFileAt(dojos.folder(id), path), {
        onNone: () => Effect.succeed<ReadonlyArray<string>>([]),
        onSome: (target) =>
          (target.file === 'learning-records'
            ? Effect.map(learningRecords.list(id), (records) =>
                records.map((record) => record.number),
              )
            : Effect.succeed([])
          ).pipe(
            Effect.map((existing) => issuesOf({ target, content, existing })),
            Effect.catchCause((cause) =>
              Effect.logError('Checking a file the tutor wrote failed', cause).pipe(Effect.as([])),
            ),
          ),
      }).pipe(Effect.withSpan('SessionSupervisor.validateWrite'))

    // Callers hold the Dojo's lock. Starts the tutor's turn with `lead`, then whatever waits in
    // the queue, then the learner's message, as one turn. The queue leaves only once it went, so
    // a failed send keeps it for the next turn.
    const beginTurn = Effect.fn('SessionSupervisor.beginTurn')(function* (
      id: DojoId,
      turn: {
        readonly lead: ReadonlyArray<TutorMessage>
        readonly learner: Option.Option<ChatMessage>
      },
    ) {
      const { queue, open, seq } = yield* liveOf(id)
      const messages = [
        ...turn.lead,
        ...queue.map((queued) => forTutor(queued.message)),
        ...Option.toArray(Option.map(turn.learner, forTutor)),
      ]
      if (!Array.isReadonlyArrayNonEmpty(messages)) return seq
      const { session } = yield* Effect.fromOption(open).pipe(
        Effect.mapError(
          () => new InfrastructureException({ cause: new Error("The Dojo's session is closed.") }),
        ),
      )
      yield* session.send(messages)
      yield* updateLive(id, (live) => ({
        ...live,
        queue: [],
        resuming: Option.map(live.resuming, (resuming) => ({
          ...resuming,
          sent: [...resuming.sent, ...messages],
        })),
      }))
      for (const queued of queue) yield* record(id, { _tag: 'QueuedMessageSent', id: queued.id })
      if (Option.isSome(turn.learner)) yield* record(id, sentEvent(turn.learner.value))
      return yield* record(id, { _tag: 'TurnChanged', turn: 'tutor' })
    })

    const recordNativeId = Effect.fn('SessionSupervisor.recordNativeId')(function* (
      id: DojoId,
      sessionId: SessionId,
      nativeId: SessionNativeId,
    ) {
      yield* dojos.update(id, (dojo) =>
        dojo.withLiveSession(new LiveSession({ id: sessionId, nativeId: Option.some(nativeId) })),
      )
    })

    // Callers hold the Dojo's lock. Closing the scope from its own consumer is safe: the consumer
    // is not interrupted, and stops reading once the closing event is handled.
    const closeOpened = Effect.fn('SessionSupervisor.closeOpened')(function* (
      id: DojoId,
      opened: Opened,
    ) {
      yield* dropDraft(id)
      yield* updateLive(id, (live) => ({
        ...live,
        open: Option.none(),
        outdated: false,
        resuming: Option.none(),
      }))
      yield* Scope.close(opened.scope, Exit.void)
    })

    // Callers hold the Dojo's lock. Answers whether the session goes on reading events. A failed
    // turn holds the queue: its session is gone, and the queue goes with the turn the learner
    // starts next, by Try again or by writing. Its scope closes here, before the lock goes, so a
    // send that comes next never finds the old CLI alive.
    const handle = Effect.fn('SessionSupervisor.handle')(function* (
      id: DojoId,
      opened: Opened,
      event: ProviderEvent,
    ) {
      const live = yield* liveOf(id)
      if (event._tag === 'ResumeFailed') return yield* startOver(id, opened)
      if (event._tag === 'SessionStarted') {
        yield* recordNativeId(id, live.sessionId, event.nativeId)
        yield* updateLive(id, (current) => ({ ...current, resuming: Option.none() }))
      }
      if (event._tag === 'FileWriteProgress') yield* draftProgress(id, event.path, event.content)
      if (event._tag === 'FileWritten') {
        yield* draftWritten(id, event.path)
        yield* fileWritten(id, live.seq, event.path)
      }
      if (event._tag === 'TurnEnded') yield* dropDraft(id)
      for (const transcriptEvent of toTranscriptEvents(dojos.folder(id), event))
        yield* record(id, transcriptEvent)
      if (event._tag !== 'TurnEnded') return true
      if (event.reason === 'failed') {
        yield* Effect.logWarning(`The tutor's turn failed (${event.kind}): ${event.message}`)
        yield* closeOpened(id, opened)
        return false
      }
      const { outdated, queue } = yield* liveOf(id)
      if (!outdated && (queue.length === 0 || !(yield* opened.session.outdated))) {
        yield* beginTurn(id, NO_TURN)
        return true
      }
      // What the learner queued goes at once, on a session with the connection and the provider in
      // use now. If it cannot go, the turn fails as a lost connection, and Try again sends the
      // queue it still holds.
      if (queue.length === 0) yield* closeOpened(id, opened)
      else
        yield* Effect.gen(function* () {
          const lead = yield* reopenLocked(id, yield* storedNativeId(id))
          yield* beginTurn(id, { lead, learner: Option.none() })
        }).pipe(
          Effect.catchCause((cause) =>
            failTurn(id, 'connection', cause, 'Moving the queue to a new session failed'),
          ),
        )
      return false
    })

    // Callers hold the Dojo's lock. Closes whatever session is open and hands the turn to the
    // learner with a failure, so the chat offers Try again. A missing Claude Code says so whatever
    // the turn was doing, since the learner has to fix that first.
    const failTurn = Effect.fn('SessionSupervisor.failTurn')(function* (
      id: DojoId,
      otherwise: TurnFailure,
      cause: Cause.Cause<unknown>,
      message: string,
    ) {
      const failure = Option.exists(
        Cause.findErrorOption(cause),
        (error) => error instanceof ClaudeCodeUnavailableException,
      )
        ? 'provider-unavailable'
        : otherwise
      yield* Effect.logError(message, cause)
      const { open, turn } = yield* liveOf(id)
      if (Option.isSome(open)) yield* closeOpened(id, open.value)
      yield* record(id, { _tag: 'TurnFailed', failure, retryAt: Option.none() })
      if (turn === 'tutor') yield* record(id, { _tag: 'TurnChanged', turn: 'learner' })
    })

    // Events that end without a failed turn mean the CLI went away, which mid-turn is a crash.
    // Either way the scope closes, so no CLI lingers; the Dojo's native id stays for the next send
    // or retry to resume.
    const retire = Effect.fn('SessionSupervisor.retire')(function* (id: DojoId, opened: Opened) {
      const live = yield* liveOf(id)
      yield* Effect.gen(function* () {
        const current = yield* liveOf(id)
        if (Option.getOrUndefined(current.open) !== opened) return
        yield* dropDraft(id)
        yield* updateLive(id, (it) => ({ ...it, open: Option.none() }))
        if (current.turn !== 'tutor') return
        yield* record(id, { _tag: 'TurnFailed', failure: 'crash', retryAt: Option.none() })
        yield* record(id, { _tag: 'TurnChanged', turn: 'learner' })
      }).pipe(
        Semaphore.withPermit(live.lock),
        Effect.catchCause((cause) => Effect.logError("Retiring the tutor's session failed", cause)),
      )
      yield* Scope.close(opened.scope, Exit.void)
    })

    // Typed by hand: a lost resume starts a fresh session from inside the consumer of the last.
    const consume = (id: DojoId, opened: Opened): Effect.Effect<void, InfrastructureException> =>
      opened.session.events.pipe(
        Stream.takeUntil(
          (event) =>
            (event._tag === 'TurnEnded' && event.reason === 'failed') ||
            event._tag === 'ResumeFailed',
        ),
        Stream.runForEachWhile((event) =>
          liveOf(id).pipe(
            Effect.flatMap((live) =>
              handle(id, opened, event).pipe(Semaphore.withPermit(live.lock)),
            ),
            // One lost event must not stop the ones after it.
            Effect.catchCause((cause) =>
              Effect.logError('Recording a tutor event failed', cause).pipe(Effect.as(true)),
            ),
          ),
        ),
        Effect.catchCause((cause) => Effect.logError("The tutor's session failed", cause)),
        Effect.andThen(retire(id, opened)),
      )

    // The session lives in a scope of its own, so it outlives the request that opened it.
    const openFor = Effect.fn('SessionSupervisor.openFor')(function* (
      dojo: Dojo,
      resume: Option.Option<SessionNativeId>,
    ) {
      const connection = yield* connections.get
      const credentials = yield* Effect.fromOption(connection.credentials).pipe(
        Effect.mapError(
          () => new InfrastructureException({ cause: new Error('No connection is in use.') }),
        ),
      )
      yield* (yield* provider.claudeCode).requireReady()
      const scope = yield* Scope.make()
      // The token lives in the session's scope, so it stops reaching the Dojo once the session ends.
      const session = yield* mcpServer.connect(dojo.id).pipe(
        Effect.flatMap((mcp) =>
          provider.open({
            cwd: dojos.folder(dojo.id),
            credentials,
            systemPrompt: teachPrompt,
            model: dojo.model,
            effort: dojo.effort,
            resume,
            mcp,
            validateWrite: validateWrite(dojo.id),
          }),
        ),
        Scope.provide(scope),
        Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))),
      )
      return { session, scope } satisfies Opened
    })

    const start = Effect.fn('SessionSupervisor.start')(function* (dojo: Dojo) {
      const today = yield* DateTime.now
      const opened = yield* openFor(dojo, Option.none())
      yield* Effect.gen(function* () {
        const sessionId = SessionId.make(crypto.randomUUID())
        const saved = yield* dojos.update(dojo.id, (stored) =>
          stored.withLiveSession(new LiveSession({ id: sessionId, nativeId: Option.none() })),
        )
        if (Option.isNone(saved)) return yield* notStored
        yield* opened.session.send([{ text: kickoff(today, dojo.topic) }])
        const live: Live = {
          sessionId,
          lock: yield* Semaphore.make(1),
          turn: 'tutor',
          seq: Seq.make(0),
          queue: [],
          open: Option.some(opened),
          outdated: false,
          resuming: Option.none(),
          draft: Option.none(),
        }
        yield* Ref.update(lives, (current) => new Map(current).set(dojo.id, live))
        yield* Effect.forkIn(consume(dojo.id, opened), opened.scope)
      }).pipe(Effect.onError((cause) => Scope.close(opened.scope, Exit.failCause(cause))))
    })

    // A queue held after a failed turn was meant for the closing session, so it goes with it. A
    // Dojo whose session moved on since `dojo` was read has started its next lesson already.
    const startNext = Effect.fn('SessionSupervisor.startNext')(function* (
      dojo: Dojo,
      lastLesson: DateTime.Utc,
    ) {
      const { lock } = yield* loadLive(dojo.id)
      yield* Effect.gen(function* () {
        yield* requireActive(dojo.id)
        const live = yield* liveOf(dojo.id)
        if (!Option.exists(dojo.liveSession, (session) => session.id === live.sessionId)) return
        if (live.turn === 'tutor') return yield* new TutorStillWorkingException()
        const today = yield* DateTime.now
        const previousNativeId = yield* storedNativeId(dojo.id)
        const opened = yield* openFor(yield* storedDojo(dojo.id), Option.none())
        yield* Effect.gen(function* () {
          // The new session's tools read the Dojo's live session, so it points there before the
          // kickoff can start the tutor; a kickoff that can't go puts the old session back.
          const sessionId = SessionId.make(crypto.randomUUID())
          const saved = yield* dojos.update(dojo.id, (stored) =>
            stored.withLiveSession(new LiveSession({ id: sessionId, nativeId: Option.none() })),
          )
          if (Option.isNone(saved)) return yield* notStored
          yield* opened.session
            .send([{ text: laterKickoff(today, lastLesson) }])
            .pipe(
              Effect.tapError(() =>
                dojos.update(dojo.id, (stored) =>
                  stored.withLiveSession(
                    new LiveSession({ id: live.sessionId, nativeId: previousNativeId }),
                  ),
                ),
              ),
            )
          for (const queued of live.queue)
            yield* record(dojo.id, { _tag: 'QueuedMessageDeleted', id: queued.id })
          if (Option.isSome(live.open)) yield* closeOpened(dojo.id, live.open.value)
          yield* updateLive(dojo.id, (current) => ({
            ...current,
            sessionId,
            queue: [],
            open: Option.some(opened),
            outdated: false,
            resuming: Option.none(),
            draft: Option.none(),
          }))
          yield* record(dojo.id, { _tag: 'TurnChanged', turn: 'tutor' })
          yield* Effect.forkIn(consume(dojo.id, opened), opened.scope)
        }).pipe(Effect.onError((cause) => Scope.close(opened.scope, Exit.failCause(cause))))
      }).pipe(Semaphore.withPermit(lock))
    })

    // Callers hold the Dojo's lock. The tutor of a fresh session knows neither the topic nor the
    // conversation so far, so it is told both first; a later session's, also the kickoff it began
    // with, which no transcript holds.
    const freshStartLead = Effect.fn('SessionSupervisor.freshStartLead')(function* (
      id: DojoId,
      upTo: Seq,
    ) {
      const { sessionId } = yield* liveOf(id)
      const dojo = yield* storedDojo(id)
      const entries = yield* transcripts.read(id, sessionId)
      const now = yield* DateTime.now
      const earlier = (yield* progress.list(id)).flatMap((lesson) =>
        lesson.sessionId === sessionId ? [] : Option.toArray(lesson.finishedAt),
      )
      const lastLesson = Array.isReadonlyArrayNonEmpty(earlier)
        ? Option.some(earlier.reduce((latest, at) => DateTime.max(latest, at)))
        : Option.none()
      const lead: Array.NonEmptyReadonlyArray<TutorMessage> = [
        { text: rejoin(now, dojo.topic) },
        ...Option.toArray(Option.map(lastLesson, (at) => ({ text: laterKickoff(now, at) }))),
        historyOf(entries.filter((entry) => entry.seq <= upTo)),
      ]
      return lead
    })

    // Callers hold the Dojo's lock, and start the turn that follows, led by what this returns, so
    // the held queue goes in it. The transcript goes on where it was: it is the same
    // conversation, whichever provider session carries it.
    // Typed by hand: it starts a consumer whose handler may reopen in turn.
    const reopenLocked: (
      id: DojoId,
      resume: Option.Option<SessionNativeId>,
    ) => Effect.Effect<ReadonlyArray<TutorMessage>, CannotOpen> = Effect.fn(
      'SessionSupervisor.reopenLocked',
    )(function* (id: DojoId, resume: Option.Option<SessionNativeId>) {
      const { open, seq } = yield* liveOf(id)
      if (Option.isSome(open)) yield* closeOpened(id, open.value)
      // A Dojo whose transcript is empty has had no conversation to go on from.
      const lead = Option.isNone(resume) && seq > 0 ? yield* freshStartLead(id, seq) : []
      const opened = yield* openFor(yield* storedDojo(id), resume)
      yield* updateLive(id, (live) => ({
        ...live,
        open: Option.some(opened),
        resuming: Option.map(resume, () => ({ upTo: live.seq, sent: [] })),
      }))
      yield* Effect.forkIn(consume(id, opened), opened.scope)
      return lead
    })

    // Callers hold the Dojo's lock. The provider lost the session `opened` resumed, so a fresh one
    // takes over, on the connection in use now, given the conversation before the reopening and
    // then what the lost one was sent, as one turn. When it was sent nothing, the Dojo stays
    // closed, and the next send or retry tries the resume again and lands here with its messages.
    const startOver = Effect.fn('SessionSupervisor.startOver')(function* (
      id: DojoId,
      opened: Opened,
    ) {
      const live = yield* liveOf(id)
      if (Option.getOrUndefined(live.open) !== opened) return false
      const { upTo, sent } = Option.getOrElse(live.resuming, () => ({
        upTo: live.seq,
        sent: [] as ReadonlyArray<TutorMessage>,
      }))
      yield* Effect.logWarning('The provider lost the session to resume; starting a fresh one.')
      yield* closeOpened(id, opened)
      if (!Array.isReadonlyArrayNonEmpty(sent)) return false
      yield* Effect.gen(function* () {
        const lead = yield* freshStartLead(id, upTo)
        const fresh = yield* openFor(yield* storedDojo(id), Option.none())
        yield* updateLive(id, (current) => ({ ...current, open: Option.some(fresh) }))
        yield* Effect.forkIn(consume(id, fresh), fresh.scope)
        yield* fresh.session.send([...lead, ...sent])
      }).pipe(
        Effect.catchCause((cause) =>
          failTurn(id, 'crash', cause, 'Starting a fresh session failed'),
        ),
      )
      return false
    })

    // A quit closes every session, and marks the turns it cut. The open session goes first, so
    // the CLI's last events land before the mark and its end is no crash. Those events may have
    // opened another session meanwhile, after a lost resume or a change of connection, and the
    // lock is held to close that one too.
    const stopOnQuit = Effect.fn('SessionSupervisor.stopOnQuit')(function* (id: DojoId) {
      const live = yield* liveOf(id)
      if (Option.isSome(live.open)) {
        yield* updateLive(id, (current) => ({ ...current, open: Option.none() }))
        yield* Scope.close(live.open.value.scope, Exit.void)
      }
      yield* Effect.gen(function* () {
        const { open, turn } = yield* liveOf(id)
        if (Option.isSome(open)) yield* closeOpened(id, open.value)
        if (turn !== 'tutor') return
        yield* record(id, { _tag: 'TurnEnded', reason: 'stopped-on-quit' })
      }).pipe(Semaphore.withPermit(live.lock))
    })

    // The supervisor's layer closes before the repositories it was built on, so the marks land
    // while the transcripts can still be written.
    yield* Effect.addFinalizer(() =>
      Effect.flatMap(Ref.get(lives), (current) =>
        Effect.forEach(
          current.keys(),
          (id) =>
            stopOnQuit(id).pipe(
              Effect.catchCause((cause) =>
                Effect.logError('Closing a session on quit failed', cause),
              ),
            ),
          { discard: true },
        ),
      ),
    )

    const storedNativeId = (id: DojoId) =>
      Effect.map(storedDojo(id), (dojo) =>
        Option.flatMap(dojo.liveSession, (liveSession) => liveSession.nativeId),
      )

    const send = Effect.fn('SessionSupervisor.send')(function* (id: DojoId, message: ChatMessage) {
      const { lock } = yield* loadLive(id)
      return yield* Effect.gen(function* () {
        yield* requireActive(id)
        // Read again under the lock: the tutor's events may have moved the turn meanwhile.
        const live = yield* liveOf(id)
        if (live.turn === 'tutor') {
          const queuedId = QueuedMessageId.make(crypto.randomUUID())
          yield* record(id, {
            _tag: 'MessageQueued',
            id: queuedId,
            text: message.text,
            ...(message.segments === undefined ? {} : { segments: message.segments }),
            from: senderOf(message),
            ...(message.lessonFinished === undefined
              ? {}
              : { lessonFinished: message.lessonFinished }),
          })
          yield* updateLive(id, (current) => ({
            ...current,
            queue: [...current.queue, { id: queuedId, message }],
          }))
          return { _tag: 'Queued', id: queuedId } satisfies SendOutcome
        }
        // An outdated session may answer with an older model than the one the learner sees chosen.
        const usable = Option.isSome(live.open) && !(yield* live.open.value.session.outdated)
        const lead = usable ? [] : yield* reopenLocked(id, yield* storedNativeId(id))
        const seq = yield* beginTurn(id, { lead, learner: Option.some(message) })
        return { _tag: 'Sent', seq } satisfies SendOutcome
      }).pipe(Semaphore.withPermit(lock))
    })

    const retry = Effect.fn('SessionSupervisor.retry')(function* (id: DojoId) {
      const { lock } = yield* loadLive(id)
      yield* Effect.gen(function* () {
        yield* requireActive(id)
        const live = yield* liveOf(id)
        const entries = yield* transcripts.read(id, live.sessionId)
        if (live.turn === 'tutor' || !endsInFailure(entries))
          return yield* new NothingToRetryException()
        const lead = yield* reopenLocked(id, yield* storedNativeId(id))
        yield* beginTurn(id, { lead: [...lead, NUDGE], learner: Option.none() })
      }).pipe(Semaphore.withPermit(lock))
    })

    const reopen = Effect.fn('SessionSupervisor.reopen')(function* (
      id: DojoId,
      options: {
        readonly resume: Option.Option<SessionNativeId>
        readonly firstMessage: Option.Option<TutorMessage>
      },
    ) {
      const { lock } = yield* loadLive(id)
      yield* reopenLocked(id, options.resume).pipe(
        Effect.flatMap((lead) =>
          beginTurn(id, {
            lead: [...lead, ...Option.toArray(options.firstMessage)],
            learner: Option.none(),
          }),
        ),
        Semaphore.withPermit(lock),
      )
    })

    // Under the lock, so a choice stored while a session opens still reaches it. An outdated session
    // may not know the model, and the next one starts with the stored choice anyway.
    const setModelAndEffort = Effect.fn('SessionSupervisor.setModelAndEffort')(function* (
      id: DojoId,
      model: ModelId,
      effort: Option.Option<Effort>,
    ) {
      const live = (yield* Ref.get(lives)).get(id)
      if (live === undefined) return
      yield* Effect.gen(function* () {
        const { open } = yield* liveOf(id)
        if (Option.isNone(open)) return
        const { session } = open.value
        if (yield* session.outdated) return yield* replaceOpened(id)
        yield* session.setModel(model)
        yield* session.setEffort(effort)
      }).pipe(Semaphore.withPermit(live.lock))
    })

    // Callers hold the Dojo's lock. A session on the learner's turn closes now; one whose tutor
    // works closes once its turn ends, so the turn is not cut.
    const replaceOpened = Effect.fn('SessionSupervisor.replaceOpened')(function* (id: DojoId) {
      const { open, turn } = yield* liveOf(id)
      if (Option.isNone(open)) return
      if (turn === 'tutor') yield* updateLive(id, (live) => ({ ...live, outdated: true }))
      else yield* closeOpened(id, open.value)
    })

    const connectionChanged = Effect.flatMap(Ref.get(lives), (current) =>
      Effect.forEach(
        current,
        ([id, live]) =>
          replaceOpened(id).pipe(
            Semaphore.withPermit(live.lock),
            Effect.catchCause((cause) =>
              Effect.logError('Moving a session to the new connection failed', cause),
            ),
          ),
        { discard: true },
      ),
    ).pipe(Effect.withSpan('SessionSupervisor.connectionChanged'))

    const deleteQueued = Effect.fn('SessionSupervisor.deleteQueued')(function* (
      id: DojoId,
      messageId: QueuedMessageId,
    ) {
      const { lock } = yield* loadLive(id)
      yield* Effect.gen(function* () {
        const { queue } = yield* liveOf(id)
        const queued = queue.find((it) => it.id === messageId)
        if (queued === undefined) return yield* new MessageAlreadySentException()
        if (senderOf(queued.message) === 'app') return yield* new MessageNotDeletableException()
        yield* record(id, { _tag: 'QueuedMessageDeleted', id: messageId })
        yield* updateLive(id, (live) => ({
          ...live,
          queue: live.queue.filter((queued) => queued.id !== messageId),
        }))
      }).pipe(Semaphore.withPermit(lock))
    })

    // Without the lock: the CLI may take a while to answer, and the events it still streams
    // meanwhile need the lock to be recorded.
    const stop = Effect.fn('SessionSupervisor.stop')(function* (id: DojoId) {
      const live = (yield* Ref.get(lives)).get(id)
      if (live === undefined || live.turn !== 'tutor' || Option.isNone(live.open))
        return yield* new TutorNotWorkingException()
      yield* live.open.value.session.interrupt
    })

    // Under the lock, so the consumer is never cut halfway through recording an event; closing the
    // scope ends it and the CLI. A Dojo the app has not opened since it launched has nothing to
    // close. What the learner queued stays, and goes with their next message.
    const close = Effect.fn('SessionSupervisor.close')(function* (id: DojoId) {
      const live = (yield* Ref.get(lives)).get(id)
      if (live === undefined) return
      yield* Effect.gen(function* () {
        const { open, turn } = yield* liveOf(id)
        if (Option.isSome(open)) yield* closeOpened(id, open.value)
        if (turn === 'tutor') yield* record(id, { _tag: 'TurnChanged', turn: 'learner' })
      }).pipe(Semaphore.withPermit(live.lock))
    })

    // The learner's queue waits for the next turn they start, but the app's own messages must go
    // on their own, so the answer is whether any is still queued.
    const hasAppQueue = Effect.fn('SessionSupervisor.hasAppQueue')(function* (dojo: Dojo) {
      if (Option.isNone(dojo.liveSession)) return false
      const entries = yield* transcripts.read(dojo.id, dojo.liveSession.value.id)
      return stillQueued(entries).some(({ from }) => from === 'app')
    })

    // The app's messages tell the tutor what the learner did, such as finishing a lesson, and the
    // learner may never write again to carry them: they go at launch and on restore, resuming the
    // session. A send that fails hands the turn back with Try again, which sends them. A working
    // tutor gets them when its turn ends.
    const sendAppQueue = Effect.fn('SessionSupervisor.sendAppQueue')(function* (id: DojoId) {
      if (Option.isNone((yield* storedDojo(id)).liveSession)) return
      const { lock } = yield* loadLive(id)
      yield* Effect.gen(function* () {
        const { queue, turn } = yield* liveOf(id)
        if (turn === 'tutor' || !queue.some(({ message }) => senderOf(message) === 'app')) return
        yield* Effect.gen(function* () {
          const lead = yield* reopenLocked(id, yield* storedNativeId(id))
          yield* beginTurn(id, { lead, learner: Option.none() })
        }).pipe(
          Effect.catchCause((cause) =>
            failTurn(id, 'connection', cause, "Sending the app's queue failed"),
          ),
        )
      }).pipe(Semaphore.withPermit(lock))
    })

    // A Dojo that cannot be read must keep neither the app from starting nor the others' queues.
    const leftOverFailed = (cause: Cause.Cause<unknown>) =>
      Effect.logError('Handling a queue left over failed', cause)
    yield* dojos.list.pipe(
      Effect.flatMap((all) =>
        Effect.forEach(
          all,
          (dojo) =>
            hasAppQueue(dojo).pipe(
              // An archived Dojo's tutor stays idle; the queue goes once it is restored.
              Effect.flatMap((appQueued) =>
                appQueued && !dojo.archived ? sendAppQueue(dojo.id) : Effect.void,
              ),
              Effect.catchCause(leftOverFailed),
            ),
          { discard: true },
        ),
      ),
      Effect.catchCause(leftOverFailed),
    )

    return SessionSupervisor.of({
      start,
      startNext,
      send,
      deleteQueued,
      stop,
      retry,
      reopen,
      close,
      sendAppQueue: (id) =>
        sendAppQueue(id).pipe(
          Effect.catchCause((cause) => Effect.logError("Sending the app's queue failed", cause)),
        ),
      connectionChanged,
      countWorking: Effect.map(
        Ref.get(lives),
        (current) => [...current.values()].filter((live) => live.turn === 'tutor').length,
      ),
      turn: (id) => Effect.map(Ref.get(lives), (current) => current.get(id)?.turn ?? 'learner'),
      draftBlocks: (id, number) =>
        Effect.map(Ref.get(lives), (current) =>
          Option.fromUndefinedOr(current.get(id)?.draft).pipe(
            Option.flatMap((draft) => draft),
            Option.filter((draft) => draft.lesson.number === number),
            Option.map((draft) => parseDraft(draft.content, { complete: draft.written }).blocks),
          ),
        ),
      setModelAndEffort,
    })
  }),
)

// What the client shows of the draft: nothing until its frontmatter closes and names the title.
function draftView(id: DojoId, draft: Draft): Option.Option<Api.DraftUpdatedDto> {
  const parsed = parseDraft(draft.content, { complete: draft.written })
  return Option.map(parsed.frontmatter, (frontmatter) => ({
    _tag: 'DraftUpdated',
    dojoId: id,
    number: draft.lesson.number,
    title: frontmatter.title,
    blocks: parsed.blocks.map((block) => blockView(block, null)),
  }))
}

// Views are plain data, so their JSON tells them apart.
function sameView(a: Api.DraftUpdatedDto): (b: Api.DraftUpdatedDto) => boolean {
  const json = JSON.stringify(a)
  return (b) => JSON.stringify(b) === json
}

function kickoff(now: DateTime.Utc, topic: DojoTopic): string {
  return [
    `Today is ${localDate(now)}. This is the learner's first session, so there are no earlier lessons.`,
    `The learner wants to learn: ${topic}`,
  ].join('\n')
}

function laterKickoff(now: DateTime.Utc, lastLesson: DateTime.Utc): string {
  return [
    `Today is ${localDate(now)}. The last lesson was on ${localDate(lastLesson)}.`,
    'Propose the next lesson from the learning records with propose_lesson.',
  ].join('\n')
}

function localDate(at: DateTime.Utc): string {
  return DateTime.formatIsoDate(DateTime.setZone(at, DateTime.zoneMakeLocal()))
}

function rejoin(now: DateTime.Utc, topic: DojoTopic): string {
  return [
    `Today is ${localDate(now)}. Your earlier session with this learner was lost; the conversation so far follows.`,
    `The learner wants to learn: ${topic}`,
  ].join('\n')
}

type MessageQueued = Extract<TranscriptEvent, { readonly _tag: 'MessageQueued' }>

function stillQueued(entries: ReadonlyArray<TranscriptEntry>): ReadonlyArray<MessageQueued> {
  const queued = new Map<QueuedMessageId, MessageQueued>()
  for (const { event } of entries) {
    if (event._tag === 'MessageQueued') queued.set(event.id, event)
    else if (event._tag === 'QueuedMessageSent' || event._tag === 'QueuedMessageDeleted')
      queued.delete(event.id)
  }
  return [...queued.values()]
}

// Only the app marks the messages it sends.
function senderOf(message: TutorMessage): Api.MessageSender {
  return message.lessonFinished === undefined ? 'learner' : 'app'
}

function sentEvent(message: ChatMessage): TranscriptEvent {
  if (message.lessonFinished !== undefined)
    return { _tag: 'LessonFinished', number: message.lessonFinished, text: message.text }
  return message.segments === undefined
    ? { _tag: 'LearnerMessage', text: message.text }
    : { _tag: 'LearnerMessage', text: message.text, segments: message.segments }
}

function forTutor({ text, lessonFinished }: ChatMessage): TutorMessage {
  return lessonFinished === undefined ? { text } : { text, lessonFinished }
}

// Whether the conversation's last item is a failed turn; events that add no item are skipped.
function endsInFailure(entries: ReadonlyArray<TranscriptEntry>): boolean {
  const last = entries.findLast(
    ({ event }) =>
      event._tag !== 'SessionStarted' &&
      event._tag !== 'TurnChanged' &&
      event._tag !== 'MessageQueued' &&
      event._tag !== 'QueuedMessageDeleted',
  )
  return last?.event._tag === 'TurnFailed'
}

// The learner's and the tutor's messages only, one line each, for a fresh session to go on from.
function historyOf(entries: ReadonlyArray<TranscriptEntry>): TutorMessage {
  const lines = conversationOf(entries.map(withFinishSent)).items.flatMap((item) =>
    item.kind === 'message'
      ? [item.role === 'learner' ? `Learner: ${toTutorText(item.segments)}` : `Tutor: ${item.text}`]
      : [],
  )
  return { text: ['Earlier conversation:', '', ...lines].join('\n') }
}

// The chat marks a finished lesson with a line, but a fresh tutor needs the answers it carried.
function withFinishSent(entry: TranscriptEntry): TranscriptEntry {
  const { event } = entry
  if (event._tag === 'LessonFinished')
    return new TranscriptEntry({ ...entry, event: { _tag: 'LearnerMessage', text: event.text } })
  if (event._tag === 'MessageQueued' && event.lessonFinished !== undefined)
    return new TranscriptEntry({
      ...entry,
      event: { _tag: 'MessageQueued', id: event.id, text: event.text, from: event.from },
    })
  return entry
}

function toTranscriptEvents(root: string, event: ProviderEvent): ReadonlyArray<TranscriptEvent> {
  switch (event._tag) {
    case 'SessionStarted':
      return [{ _tag: 'SessionStarted', nativeId: event.nativeId }]
    case 'TextDelta':
      return [{ _tag: 'TutorTextDelta', text: event.text }]
    case 'TurnEnded':
      return event.reason === 'failed'
        ? [
            {
              _tag: 'TurnFailed',
              failure: event.kind,
              retryAt: Option.map(event.retryAt, DateTime.fromDateUnsafe),
            },
            { _tag: 'TurnChanged', turn: 'learner' },
          ]
        : [{ _tag: 'TurnChanged', turn: 'learner' }]
    case 'ResumeFailed':
    case 'FileWriteProgress':
    case 'FileWritten':
      return []
    case 'ToolActivity':
      return Option.toArray(
        Option.map(
          label({
            root,
            tool: event.tool,
            input: event.input,
            status: event.status,
            ...(event.result === undefined ? {} : { result: event.result }),
          }),
          (text) => ({
            _tag: 'ToolActivity' as const,
            id: event.toolUseId,
            label: text,
            status: event.status,
          }),
        ),
      )
  }
}

// The client needs no native id: it only names the session to the provider.
function toClientEvent(dojoId: DojoId, { seq, event }: TranscriptEntry): Api.DojoEventDto {
  switch (event._tag) {
    case 'SessionStarted':
      return { _tag: 'SessionStarted', dojoId, seq }
    case 'LearnerMessage':
      return { _tag: 'LearnerMessage', dojoId, seq, segments: segmentsOf(event) }
    case 'LessonFinished':
      return { _tag: 'LessonFinished', dojoId, seq, number: event.number }
    case 'TutorTextDelta':
      return { _tag: 'TutorTextDelta', dojoId, seq, text: event.text }
    case 'TurnChanged':
      return { _tag: 'TurnChanged', dojoId, seq, turn: event.turn }
    case 'ToolActivity':
      return {
        _tag: 'ToolActivityChanged',
        dojoId,
        seq,
        id: event.id,
        label: event.label,
        status: event.status,
      }
    case 'MessageQueued':
      return {
        _tag: 'MessageQueued',
        dojoId,
        seq,
        id: event.id,
        segments: segmentsOf(event),
        from: event.from,
        lessonFinished: event.lessonFinished ?? null,
      }
    case 'QueuedMessageSent':
    case 'QueuedMessageDeleted':
      return { ...event, dojoId, seq }
    case 'TurnFailed':
      return {
        _tag: 'TurnFailed',
        dojoId,
        seq,
        failure: event.failure,
        retryAt: Option.getOrNull(Option.map(event.retryAt, DateTime.formatIso)),
      }
    case 'TurnEnded':
      return { ...event, dojoId, seq }
  }
}
