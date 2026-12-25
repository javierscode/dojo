import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  type DojoDto,
  DojoId,
  ModelId,
  QueuedMessageId,
  type SendMessageQueuedResponseDto,
  Seq,
  type TurnFailure,
} from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { DateTime, Effect, Layer, Option, Ref } from 'effect'
import { TestClock } from 'effect/testing'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'
import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import { TranscriptEntry } from '@/domain/entities/transcript-entry.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { ProviderEvent } from '@/domain/repositories/provider.repository'
import { TranscriptRepository } from '@/domain/repositories/transcript.repository'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'
import { archiveDojoController } from '@/infrastructure/controllers/dojo/archive-dojo.controller'
import { createDojoController } from '@/infrastructure/controllers/dojo/create-dojo.controller'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as FsDojoRepository from '@/infrastructure/repositories/dojo/fs-dojo.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryLearningRecordRepository from '@/infrastructure/repositories/files/in-memory-learning-record.repository'
import * as InMemoryMissionRepository from '@/infrastructure/repositories/files/in-memory-mission.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import * as InMemoryMcpServerRepository from '@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'
import * as FsTranscriptRepository from '@/infrastructure/repositories/transcript/fs-transcript.repository'
import * as InMemoryTranscriptRepository from '@/infrastructure/repositories/transcript/in-memory-transcript.repository'

import { retryTurnController } from './retry-turn.controller'
import { sendMessageController } from './send-message.controller'

describe('retryTurnController', () => {
  describe("given the tutor's turn failed in a Dojo since archived", () => {
    it.effect('should fail to retry, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoWhoseTurnFailed()
        yield* archiveDojoController({ dojoId })

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect({ response, received: yield* received() }).toEqual({
          response: { status: 409, body: { _tag: 'DojoArchived' } },
          received: [[KICKOFF]],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given the tutor's turn failed", () => {
    it.effect('should resume the failed session and ask the tutor to continue', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoWhoseTurnFailed()

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const sessions = yield* provider.sessions
        expect({
          response,
          sessions: sessions.map(({ spec, received, closed }) => ({
            resume: spec.resume,
            model: spec.model,
            effort: spec.effort,
            received,
            closed,
          })),
          last: (yield* transcript()).at(-1),
        }).toEqual({
          response: { status: 200, body: {} },
          sessions: [
            {
              resume: Option.none(),
              model: Option.some('sonnet'),
              effort: Option.some('high'),
              received: [KICKOFF],
              closed: true,
            },
            {
              resume: Option.some('n1'),
              model: Option.some('sonnet'),
              effort: Option.some('high'),
              received: [NUDGE],
              closed: false,
            },
          ],
          last: entry(5, { _tag: 'TurnChanged', turn: 'tutor' }),
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given the tutor's turn failed, and no Claude Code on this Mac", () => {
    it.effect('should fail for want of it, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoWhoseTurnFailed()
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect({ response, received: yield* received() }).toEqual({
          response: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          received: [[KICKOFF]],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message queued during the turn that failed', () => {
    it.effect('should hold it through the failure, then send it after the nudge', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo()
        const queued = yield* queue(dojoId, 'Y en no_std?')
        yield* fail(5)
        const held = yield* received()

        // When
        yield* retryTurnController({ dojoId })

        // Then
        expect({ held, received: yield* received(), transcript: yield* transcript() }).toEqual({
          held: [[KICKOFF]],
          received: [[KICKOFF], [NUDGE, { text: 'Y en no_std?' }]],
          transcript: [
            entry(1, { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }),
            entry(2, { _tag: 'TutorTextDelta', text: 'Hola' }),
            entry(3, { _tag: 'MessageQueued', id: queued, text: 'Y en no_std?', from: 'learner' }),
            entry(4, { _tag: 'TurnFailed', failure: 'connection', retryAt: Option.none() }),
            entry(5, { _tag: 'TurnChanged', turn: 'learner' }),
            entry(6, { _tag: 'QueuedMessageSent', id: queued }),
            entry(7, { _tag: 'TurnChanged', turn: 'tutor' }),
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message queued during a turn that failed before the app quit', () => {
    it.effect('should send it after the nudge once the app is relaunched', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const { dojoId, queued } = yield* Effect.gen(function* () {
          const dojoId = yield* workingDojo()
          const queued = yield* queue(dojoId, 'Y en no_std?')
          yield* fail(5, 'auth')
          return { dojoId, queued }
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { response, sessions, transcript } = yield* Effect.gen(function* () {
          yield* connect()
          const response = yield* retryTurnController({ dojoId })
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          return {
            response,
            sessions: yield* provider.sessions,
            transcript: yield* transcriptOf(dojoId),
          }
        }).pipe(Effect.provide(fsFakes(folder)))

        // Then
        expect({
          response,
          sessions: sessions.map(({ spec, sends }) => ({ resume: spec.resume, sends })),
          transcript: transcript.map(({ seq, event }) => ({ seq, event })).slice(2),
        }).toEqual({
          response: { status: 200, body: {} },
          sessions: [{ resume: Option.some('n1'), sends: [[NUDGE, { text: 'Y en no_std?' }]] }],
          transcript: [
            {
              seq: 3,
              event: { _tag: 'MessageQueued', from: 'learner', id: queued, text: 'Y en no_std?' },
            },
            { seq: 4, event: { _tag: 'TurnFailed', failure: 'auth', retryAt: Option.none() } },
            { seq: 5, event: { _tag: 'TurnChanged', turn: 'learner' } },
            { seq: 6, event: { _tag: 'QueuedMessageSent', id: queued } },
            { seq: 7, event: { _tag: 'TurnChanged', turn: 'tutor' } },
          ],
        })
      }),
    )
  })

  describe("given the learner's turn with no failure as the last item", () => {
    it.effect('should fail to retry, opening no session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* workingDojo()
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* InMemoryClientEventRepository.awaitPublished(3)

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect({ response, sessions: (yield* provider.sessions).length }).toEqual({
          response: { status: 409, body: { _tag: 'NothingToRetry' } },
          sessions: 1,
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given the retried turn is under way', () => {
    it.effect('should fail to retry it again', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* dojoWhoseTurnFailed()
        yield* retryTurnController({ dojoId })

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: 'NothingToRetry' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given an unknown Dojo', () => {
    it.effect('should fail to retry', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d'

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: 'DojoNotFound' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a Dojo id that is not one', () => {
    it.effect('should fail to retry', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = '../rust'

        // When
        const response = yield* retryTurnController({ dojoId })

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: 'InvalidRequest' } })
      }).pipe(Effect.provide(fakes())),
    )
  })
})

const AT = DateTime.makeUnsafe('2026-12-20T12:00:00Z')

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
}

const NUDGE = { text: 'Please continue where you left off.' }

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Hola' },
]

function fakes() {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  )
}

function fsFakes(folder: string) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        FsTranscriptRepository.layer.pipe(
          Layer.provideMerge(FsDojoRepository.layer({ root: folder })),
        ),
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  )
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), 'dojo-retry-'))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  )
}

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some('claude-code'), apiKey: Option.none() }),
  )
})

// A Dojo on Sonnet at high effort whose tutor is still writing its first reply.
const workingDojo = Effect.fn(function* () {
  yield* TestClock.setTime(AT.epochMilliseconds)
  yield* connect()
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  yield* provider.script(OPEN_TURN)
  const response = yield* createDojoController({
    topic: 'Rust para firmware',
    model: ModelId.make('sonnet'),
    effort: 'high',
  })
  yield* InMemoryClientEventRepository.awaitPublished(2)
  return DojoId.make((response.body as DojoDto).id)
})

const dojoWhoseTurnFailed = Effect.fn(function* () {
  const dojoId = yield* workingDojo()
  yield* fail(4)
  return dojoId
})

// The connection drops mid-reply, unless another failure is named.
const fail = Effect.fn(function* (published: number, kind: TurnFailure = 'connection') {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  yield* provider.emit([
    {
      _tag: 'TurnEnded',
      reason: 'failed',
      kind,
      message: 'The turn failed.',
      retryAt: Option.none(),
    },
  ])
  yield* InMemoryClientEventRepository.awaitPublished(published)
})

const queue = Effect.fn(function* (dojoId: DojoId, text: string) {
  const response = yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text }] })
  return (
    (response.body as Partial<SendMessageQueuedResponseDto>).queued?.id ??
    QueuedMessageId.make('00000000-0000-4000-8000-000000000000')
  )
})

const received = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  return (yield* provider.sessions).map((session) => session.received)
})

// The Dojo's live transcript, read back from its folder.
const transcriptOf = Effect.fn(function* (dojoId: DojoId) {
  const dojo = Option.getOrThrow(yield* (yield* DojoRepository).get(dojoId))
  const { id } = Option.getOrThrow(dojo.liveSession)
  return yield* (yield* TranscriptRepository).read(dojoId, id)
})

const transcript = Effect.fn(function* () {
  const store = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
  return (yield* Ref.get(store.lines)).map((line) => line.entry)
})

function entry(seq: number, event: TranscriptEntry['event']) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event })
}
