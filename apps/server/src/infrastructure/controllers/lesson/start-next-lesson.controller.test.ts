import { type DojoDto, DojoId, LessonNumber, ModelId, type SessionId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { Context, DateTime, Effect, Layer, Option, Ref, Stream, SubscriptionRef } from 'effect'
import { TestClock } from 'effect/testing'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'
import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import { LiveSession } from '@/domain/entities/dojo.entity'
import * as LessonProgressMother from '@/domain/entities/lesson-progress.mother'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { type ProviderEvent, ProviderRepository } from '@/domain/repositories/provider.repository'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'
import { createDojoController } from '@/infrastructure/controllers/dojo/create-dojo.controller'
import { listDojosController } from '@/infrastructure/controllers/dojo/list-dojos.controller'
import { retryTurnController } from '@/infrastructure/controllers/session/retry-turn.controller'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryLearningRecordRepository from '@/infrastructure/repositories/files/in-memory-learning-record.repository'
import * as InMemoryMissionRepository from '@/infrastructure/repositories/files/in-memory-mission.repository'
import * as InMemoryReferenceRepository from '@/infrastructure/repositories/files/in-memory-reference.repository'
import * as InMemoryLessonFileRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-file.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import * as InMemoryMcpServerRepository from '@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'
import * as InMemoryTranscriptRepository from '@/infrastructure/repositories/transcript/in-memory-transcript.repository'

import { listLessonsController } from './list-lessons.controller'
import { startNextLessonController } from './start-next-lesson.controller'

const CREATED_AT = DateTime.makeUnsafe('2026-12-20T09:00:00Z')
const FINISHED_AT = DateTime.makeUnsafe('2026-12-20T10:00:00Z')
const GIVEN_AT = DateTime.makeUnsafe('2026-12-20T10:05:00Z')
const NEXT_DAY = DateTime.makeUnsafe('2026-12-21T09:00:00Z')

const HAIKU = ModelId.make('claude-haiku-5-5')

const LATER_KICKOFF = {
  text: 'Today is 2026-12-21. The last lesson was on 2026-12-20.\nPropose the next lesson from the learning records with propose_lesson.',
}

const TURN_ENDED: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Hola' },
  { _tag: 'TurnEnded', reason: 'completed' },
]

const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Actualizo tus registros' },
]

const NEXT_STARTED: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n2') },
]

const NEXT_CRASHED: ReadonlyArray<ProviderEvent> = [
  ...NEXT_STARTED,
  {
    _tag: 'TurnEnded',
    reason: 'failed',
    kind: 'crash',
    message: 'The CLI exited.',
    retryAt: Option.none(),
  },
]

const LATER_REJOIN = {
  text: 'Today is 2026-12-21. Your earlier session with this learner was lost; the conversation so far follows.\nThe learner wants to learn: Rust para firmware',
}

const NUDGE = { text: 'Please continue where you left off.' }

type Stage = 'studying' | 'reviewing' | 'ready'

describe('startNextLessonController', () => {
  describe('given lesson 1 reviewed in a Dojo since archived', () => {
    it.effect('should fail to start lesson 2, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        yield* (yield* DojoRepository).update(dojoId, (dojo) => dojo.archive())

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        const sessions = yield* (yield* InMemoryProviderRepository.InMemoryProviderStore).sessions
        expect({ response, sessions: sessions.length }).toEqual({
          response: { status: 409, body: { _tag: 'DojoArchived' } },
          sessions: 1,
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given lesson 1 reviewed on the learner's turn", () => {
    it.effect('should start lesson 2 in a new session with the later kickoff', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const first = yield* liveSessionId(dojoId)
        yield* TestClock.setTime(NEXT_DAY.epochMilliseconds)

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        const sessions = yield* (yield* InMemoryProviderRepository.InMemoryProviderStore).sessions
        expect({
          response,
          sessions: sessions.map((session) => ({
            closed: session.closed,
            model: session.spec.model,
            effort: session.spec.effort,
            received: session.received,
          })),
        }).toEqual({
          response: { status: 200, body: { number: 2 } },
          sessions: [
            {
              closed: true,
              model: Option.none(),
              effort: Option.none(),
              received: [expect.anything()],
            },
            {
              closed: false,
              model: Option.some(HAIKU),
              effort: Option.some('low'),
              received: [LATER_KICKOFF],
            },
          ],
        })
        expect(yield* liveSessionId(dojoId)).not.toEqual(first)
      }).pipe(Effect.provide(fakes())),
    )

    it.effect("should keep the new session's native id as the Dojo's live session", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const first = yield* liveSessionId(dojoId)
        yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
          store.script(NEXT_STARTED),
        )

        // When
        yield* startNextLessonController({ dojoId })

        // Then
        yield* awaitSessionsStarted(2)
        const live = yield* liveSession(dojoId)
        expect({ moved: live.id !== first, nativeId: live.nativeId }).toEqual({
          moved: true,
          nativeId: Option.some(SessionNativeId.make('n2')),
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect("should go on with the Dojo's seq in the new session's transcript", () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
          store.script(NEXT_STARTED),
        )

        // When
        yield* startNextLessonController({ dojoId })

        // Then
        yield* awaitSessionsStarted(2)
        const sessionId = yield* liveSessionId(dojoId)
        const lines = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
          Ref.get(store.lines),
        )
        expect(
          lines
            .filter((line) => line.sessionId === sessionId)
            .map(({ entry }) => ({ seq: entry.seq, event: entry.event._tag })),
        ).toEqual([
          { seq: 4, event: 'TurnChanged' },
          { seq: 5, event: 'SessionStarted' },
        ])
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should point the Dojo at the new session before its kickoff goes', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const first = yield* liveSessionId(dojoId)

        // When
        yield* startNextLessonController({ dojoId })

        // Then
        const probe = yield* SendProbe
        expect(yield* Ref.get(probe.liveAtSend)).toEqual([first, yield* liveSessionId(dojoId)])
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should move the Dojo back to planning', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)

        // When
        yield* startNextLessonController({ dojoId })

        // Then
        const listed = (yield* listDojosController({})).body as ReadonlyArray<DojoDto>
        expect(listed.map((dojo) => dojo.phase)).toEqual(['planning'])
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should list lesson 2 as being agreed until the tutor proposes it', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)

        // When
        yield* startNextLessonController({ dojoId })

        // Then
        const listed = (yield* listLessonsController({ dojoId })).body as ReadonlyArray<{
          number: number
          status: string
        }>
        expect(listed.map(({ number, status }) => ({ number, status }))).toEqual([
          { number: 1, status: 'published' },
          { number: 2, status: 'agreeing' },
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given lesson 1 reviewed, and no Claude Code on this Mac', () => {
    it.effect('should fail for want of it, leaving the Dojo on its session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const before = yield* liveSession(dojoId)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        expect({
          response,
          live: yield* liveSession(dojoId),
          closed: (yield* provider.sessions).map((session) => session.closed),
        }).toEqual({
          response: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          live: before,
          closed: [false],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given lesson 1 reviewed, and a kickoff that can't go", () => {
    it.effect('should fail, leaving the Dojo on its session and closing the new one', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const before = yield* liveSession(dojoId)
        const lines = yield* transcriptLength()
        yield* Ref.set((yield* SendProbe).failing, true)

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        const sessions = yield* (yield* InMemoryProviderRepository.InMemoryProviderStore).sessions
        expect({
          response,
          live: yield* liveSession(dojoId),
          closed: sessions.map((session) => session.closed),
          lines: yield* transcriptLength(),
        }).toEqual({
          response: { status: 500, body: { _tag: 'InternalError' } },
          live: new LiveSession({
            id: before.id,
            nativeId: Option.some(SessionNativeId.make('n1')),
          }),
          closed: [false, true],
          lines,
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given lesson 2's session lost after it crashed", () => {
    it.effect('should tell the fresh session it rejoins a later session, then retry', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', TURN_ENDED)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* TestClock.setTime(NEXT_DAY.epochMilliseconds)
        yield* provider.script(NEXT_CRASHED)
        yield* startNextLessonController({ dojoId })
        yield* InMemoryClientEventRepository.awaitPublished(7)
        yield* provider.script([{ _tag: 'ResumeFailed' }])

        // When
        yield* retryTurnController({ dojoId })

        // Then
        const sessions = yield* provider.awaitSessions((all) => (all[3]?.sends.length ?? 0) > 0)
        expect(sessions.map(({ spec, sends }) => ({ resume: spec.resume, sends }))).toEqual([
          { resume: Option.none(), sends: [[expect.anything()]] },
          { resume: Option.none(), sends: [[LATER_KICKOFF]] },
          { resume: Option.some('n2'), sends: [[NUDGE]] },
          {
            resume: Option.none(),
            sends: [[LATER_REJOIN, LATER_KICKOFF, { text: 'Earlier conversation:\n' }, NUDGE]],
          },
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given lesson 1 reviewed during the tutor's turn", () => {
    it.effect('should refuse while the tutor works, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson('ready', OPEN_TURN)

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        const sessions = yield* (yield* InMemoryProviderRepository.InMemoryProviderStore).sessions
        expect({
          response,
          sessions: sessions.map((session) => session.closed),
        }).toEqual({
          response: { status: 409, body: { _tag: 'TutorStillWorking' } },
          sessions: [false],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe.each<Stage>(['studying', 'reviewing'])('given lesson 1 %s', (stage) => {
    it.effect('should refuse until the lesson is reviewed, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* withLesson(stage, TURN_ENDED)

        // When
        const response = yield* startNextLessonController({ dojoId })

        // Then
        const sessions = yield* (yield* InMemoryProviderRepository.InMemoryProviderStore).sessions
        expect({
          response,
          sessions: sessions.map((session) => session.closed),
        }).toEqual({
          response: { status: 409, body: { _tag: 'LessonNotReviewed' } },
          sessions: [false],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a Dojo that doesn't exist", () => {
    it.effect('should fail as not found', () =>
      Effect.gen(function* () {
        // When
        const response = yield* startNextLessonController({
          dojoId: '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d',
        })

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: 'DojoNotFound' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a request without a Dojo id', () => {
    it.effect('should fail as an invalid request', () =>
      Effect.gen(function* () {
        // When
        const response = yield* startNextLessonController({})

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: 'InvalidRequest' } })
      }).pipe(Effect.provide(fakes())),
    )
  })
})

// The provider is the app's boundary, so the tests watch and break the sends there.
class SendProbe extends Context.Service<
  SendProbe,
  {
    /** The Dojo's live session as each send went, in order. */
    readonly liveAtSend: Ref.Ref<ReadonlyArray<SessionId | undefined>>
    /** While set, every send fails, as a CLI gone before it read the message does. */
    readonly failing: Ref.Ref<boolean>
  }
>()('test/SendProbe') {}

const probeLayer = Layer.effect(
  SendProbe,
  Effect.all({
    liveAtSend: Ref.make<ReadonlyArray<SessionId | undefined>>([]),
    failing: Ref.make(false),
  }).pipe(Effect.map(SendProbe.of)),
)

// The tests hold one Dojo, so the first is the one sent to.
const probedProvider = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const inner = yield* ProviderRepository
    const dojos = yield* DojoRepository
    const probe = yield* SendProbe
    return ProviderRepository.of({
      ...inner,
      open: (spec) =>
        Effect.map(inner.open(spec), (session) => ({
          ...session,
          send: (messages) =>
            Effect.gen(function* () {
              const [dojo] = yield* dojos.list
              const live = Option.getOrUndefined(
                Option.flatMap(Option.fromUndefinedOr(dojo), (it) => it.liveSession),
              )
              yield* Ref.update(probe.liveAtSend, (all) => [...all, live?.id])
              if (yield* Ref.get(probe.failing))
                return yield* new InfrastructureException({ cause: new Error('The CLI is gone.') })
              yield* session.send(messages)
            }),
        })),
    })
  }),
)

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provide(probedProvider),
    Layer.provideMerge(
      Layer.mergeAll(
        probeLayer,
        InMemoryDojoRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryReferenceRepository.layer,
        InMemoryLessonFileRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  )
}

// A Dojo on Haiku at low effort whose first session's tutor played `events`, with lesson 1
// published by that session and brought to `stage`.
const withLesson = Effect.fn(function* (stage: Stage, events: ReadonlyArray<ProviderEvent>) {
  yield* TestClock.setTime(CREATED_AT.epochMilliseconds)
  yield* InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
    Ref.set(
      store.connection,
      new Connection({ inUse: Option.some('claude-code'), apiKey: Option.none() }),
    ),
  )
  yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) => store.script(events))
  const response = yield* createDojoController({ topic: 'Rust para firmware' })
  const dojoId = DojoId.make((response.body as DojoDto).id)
  yield* InMemoryClientEventRepository.awaitPublished(events.length)
  yield* (yield* DojoRepository).update(dojoId, (dojo) =>
    dojo.withModelAndEffort(HAIKU, Option.some('low')),
  )
  const sessionId = yield* liveSessionId(dojoId)
  const progress = LessonProgressMother.create({
    number: LessonNumber.make(1),
    sessionId,
    finished: stage !== 'studying',
    finishedAt: stage === 'studying' ? Option.none() : Option.some(FINISHED_AT),
    feedback:
      stage === 'ready'
        ? Option.some({
            items: { w1: { verdict: 'correct', comment: 'Bien.' } },
            givenAt: GIVEN_AT,
          })
        : Option.none(),
  })
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[dojoId, [progress]]])),
  )
  return dojoId
})

const liveSession = Effect.fn(function* (dojoId: DojoId) {
  const dojo = yield* (yield* DojoRepository).get(dojoId)
  return Option.getOrThrow(Option.flatMap(dojo, (found) => found.liveSession))
})

const liveSessionId = Effect.fn(function* (dojoId: DojoId) {
  return (yield* liveSession(dojoId)).id
})

const transcriptLength = () =>
  InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
    Effect.map(Ref.get(store.lines), (lines) => lines.length),
  )

// The supervisor records a session's start on a fiber of its own, and the test clock never moves.
const awaitSessionsStarted = (count: number) =>
  InMemoryClientEventRepository.InMemoryClientEventStore.use((store) =>
    SubscriptionRef.changes(store.published).pipe(
      Stream.filter(
        (all) =>
          all.filter(({ event }) => (event as { readonly _tag: string })._tag === 'SessionStarted')
            .length >= count,
      ),
      Stream.runHead,
    ),
  )
