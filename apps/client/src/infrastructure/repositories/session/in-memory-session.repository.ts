import { type DojoId, QueuedMessageId, Seq, type SessionId } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import type { Transcript } from '@/domain/entities/transcript.entity'
import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { MessageAlreadySentException } from '@/domain/exceptions/message-already-sent.exception'
import { NothingToRetryException } from '@/domain/exceptions/nothing-to-retry.exception'
import { TutorNotWorkingException } from '@/domain/exceptions/tutor-not-working.exception'
import { type SendMessageInput, SessionRepository } from '@/domain/repositories/session.repository'

/**
 * Main's live transcripts as the renderer sees them, each Dojo's earlier sessions by id, and every
 * message sent.
 */
export class InMemorySessionStore extends Context.Service<
  InMemorySessionStore,
  {
    readonly transcripts: Ref.Ref<ReadonlyMap<DojoId, Transcript>>
    readonly sessions: Ref.Ref<ReadonlyMap<DojoId, ReadonlyMap<SessionId, Transcript>>>
    readonly sent: Ref.Ref<ReadonlyArray<SendMessageInput>>
    /** Each Dojo whose turn was stopped, once per stop. */
    readonly stops: Ref.Ref<ReadonlyArray<DojoId>>
    /** Each Dojo whose failed turn was retried, once per retry. */
    readonly retries: Ref.Ref<ReadonlyArray<DojoId>>
    /** While set, no Claude Code on this Mac can run a tutor, and every session is closed. */
    readonly claudeCodeUnavailable: Ref.Ref<boolean>
  }
>()('client/infrastructure/repositories/session/InMemorySessionStore') {}

const storeLayer = Layer.effect(
  InMemorySessionStore,
  Effect.gen(function* () {
    return InMemorySessionStore.of({
      transcripts: yield* Ref.make<ReadonlyMap<DojoId, Transcript>>(new Map()),
      sessions: yield* Ref.make<ReadonlyMap<DojoId, ReadonlyMap<SessionId, Transcript>>>(new Map()),
      sent: yield* Ref.make<ReadonlyArray<SendMessageInput>>([]),
      stops: yield* Ref.make<ReadonlyArray<DojoId>>([]),
      retries: yield* Ref.make<ReadonlyArray<DojoId>>([]),
      claudeCodeUnavailable: yield* Ref.make(false),
    })
  }),
)

export const layer = Layer.effect(
  SessionRepository,
  Effect.gen(function* () {
    const store = yield* InMemorySessionStore
    const transcript = (dojoId: DojoId) =>
      Effect.flatMap(Ref.get(store.transcripts), (transcripts) => {
        const found = transcripts.get(dojoId)
        return found === undefined ? Effect.fail(unknownDojo()) : Effect.succeed(found)
      })
    const save = (dojoId: DojoId, transcript: Transcript) =>
      Ref.update(store.transcripts, (transcripts) => new Map(transcripts).set(dojoId, transcript))
    const claudeCodeReady = Effect.gen(function* () {
      if (yield* Ref.get(store.claudeCodeUnavailable))
        return yield* new ClaudeCodeUnavailableException()
    })
    return SessionRepository.of({
      transcript: (dojoId, sessionId) =>
        sessionId === undefined
          ? transcript(dojoId)
          : Effect.flatMap(Ref.get(store.sessions), (sessions) => {
              const found = sessions.get(dojoId)?.get(sessionId)
              return found === undefined ? Effect.fail(unknownSession()) : Effect.succeed(found)
            }),
      send: (input) =>
        Effect.gen(function* () {
          const before = yield* transcript(input.dojoId)
          yield* claudeCodeReady
          yield* Ref.update(store.sent, (sent) => [...sent, input])
          if (before.turn === 'tutor') {
            const id = QueuedMessageId.make(crypto.randomUUID())
            yield* save(
              input.dojoId,
              before.apply({
                _tag: 'MessageQueued',
                seq: Seq.make(before.seq + 1),
                id,
                segments: input.message,
                from: 'learner',
                lessonFinished: null,
              }),
            )
            return { _tag: 'Queued' as const, id }
          }
          const after = before
            .apply({
              _tag: 'LearnerMessage',
              seq: Seq.make(before.seq + 1),
              segments: input.message,
            })
            .apply({ _tag: 'TurnChanged', seq: Seq.make(before.seq + 2), turn: 'tutor' })
          yield* save(input.dojoId, after)
          return { _tag: 'Sent' as const, seq: after.seq }
        }),
      deleteQueued: (input) =>
        Effect.gen(function* () {
          const before = yield* transcript(input.dojoId)
          if (!before.queued.some((message) => message.id === input.id))
            return yield* new MessageAlreadySentException()
          yield* save(
            input.dojoId,
            before.apply({
              _tag: 'QueuedMessageDeleted',
              seq: Seq.make(before.seq + 1),
              id: input.id,
            }),
          )
        }),
      // Main answers at once; the interrupted turn ends through the events it pushes later.
      stop: (dojoId) =>
        Effect.gen(function* () {
          const current = yield* transcript(dojoId)
          if (current.turn !== 'tutor') return yield* new TutorNotWorkingException()
          yield* Ref.update(store.stops, (stops) => [...stops, dojoId])
        }),
      retry: (dojoId) =>
        Effect.gen(function* () {
          const before = yield* transcript(dojoId)
          if (before.turn === 'tutor' || before.items.at(-1)?.kind !== 'failure')
            return yield* new NothingToRetryException()
          yield* claudeCodeReady
          yield* Ref.update(store.retries, (retries) => [...retries, dojoId])
          yield* save(
            dojoId,
            before.apply({ _tag: 'TurnChanged', seq: Seq.make(before.seq + 1), turn: 'tutor' }),
          )
        }),
    })
  }),
).pipe(Layer.provideMerge(storeLayer))

function unknownDojo(): InfrastructureException {
  return new InfrastructureException({ cause: new Error('Main has no such Dojo.') })
}

function unknownSession(): InfrastructureException {
  return new InfrastructureException({ cause: new Error('The Dojo has no such session.') })
}
