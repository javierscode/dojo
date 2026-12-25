import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { type DojoDto, DojoId, LessonNumber, Seq } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { DateTime, Effect, Layer, Option, Ref, SubscriptionRef } from 'effect'
import { TestClock } from 'effect/testing'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'
import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import * as DojoMother from '@/domain/entities/dojo.mother'
import { LessonFile } from '@/domain/entities/lesson-file.entity'
import type { LessonProgress } from '@/domain/entities/lesson-progress.entity'
import * as LessonProgressMother from '@/domain/entities/lesson-progress.mother'
import { TranscriptEntry } from '@/domain/entities/transcript-entry.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { ProviderEvent } from '@/domain/repositories/provider.repository'
import { TranscriptRepository } from '@/domain/repositories/transcript.repository'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'
import { archiveDojoController } from '@/infrastructure/controllers/dojo/archive-dojo.controller'
import { createDojoController } from '@/infrastructure/controllers/dojo/create-dojo.controller'
import { listDojosController } from '@/infrastructure/controllers/dojo/list-dojos.controller'
import { restoreDojoController } from '@/infrastructure/controllers/dojo/restore-dojo.controller'
import { deleteQueuedMessageController } from '@/infrastructure/controllers/session/delete-queued-message.controller'
import { getTranscriptController } from '@/infrastructure/controllers/session/get-transcript.controller'
import { retryTurnController } from '@/infrastructure/controllers/session/retry-turn.controller'
import { sendMessageController } from '@/infrastructure/controllers/session/send-message.controller'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as FsDojoRepository from '@/infrastructure/repositories/dojo/fs-dojo.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryLearningRecordRepository from '@/infrastructure/repositories/files/in-memory-learning-record.repository'
import * as InMemoryMissionRepository from '@/infrastructure/repositories/files/in-memory-mission.repository'
import * as InMemoryReferenceRepository from '@/infrastructure/repositories/files/in-memory-reference.repository'
import * as InMemoryLessonFileRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-file.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import * as InMemoryMcpServerRepository from '@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'
import * as FsTranscriptRepository from '@/infrastructure/repositories/transcript/fs-transcript.repository'
import * as InMemoryTranscriptRepository from '@/infrastructure/repositories/transcript/in-memory-transcript.repository'

import { finishLessonController } from './finish-lesson.controller'

const CREATED_AT = DateTime.makeUnsafe('2026-12-20T09:00:00Z')
const FINISHED_AT = DateTime.makeUnsafe('2026-12-20T10:00:00Z')

const LESSON = [
  '---',
  'title: Ownership and borrowing',
  'objective: Predict when a value moves and when it is borrowed.',
  'duration: 15',
  'primarySource:',
  '  title: The Rust Book, ch. 4',
  '  url: https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html',
  '---',
  'Each value has one owner.',
  '',
  '```quiz id=w1',
  'question: What does `let b = a;` do to a `String` named `a`?',
  'attempts: 2',
  'options:',
  '  - text: Copies it, so both stay valid',
  '  - text: Moves it, so `a` is invalid',
  '    correct: true',
  '  - text: Borrows it until `b` drops',
  '```',
  '',
  '```quiz id=q2',
  'question: Does `let n = m;` move an `i32`?',
  'options:',
  '  - text: No, it copies it',
  '    correct: true',
  '  - text: Yes, it moves it',
  '```',
  '',
  '````freeform id=f1',
  'mode: code',
  'language: rust',
  'prompt: Write a function that takes a `&str` and returns its length.',
  'solution: |',
  '  ```rust',
  '  fn len(s: &str) -> usize { s.len() }',
  '  ```',
  '````',
  '',
].join('\n')

const ANSWERS = {
  quizHistory: { w1: { picks: [2, 1] } },
  answers: { f1: { text: 'fn len…', revealed: false } },
}

const FINISH = {
  text: [
    'The learner finished lesson 1. Their answers, by block:',
    '',
    '```json',
    JSON.stringify(
      [
        { id: 'w1', type: 'quiz', picks: [2, 1], gotIt: true },
        { id: 'q2', type: 'quiz', unanswered: true },
        { id: 'f1', type: 'freeform', text: 'fn len…', revealed: false },
      ],
      null,
      2,
    ),
    '```',
  ].join('\n'),
  lessonFinished: LessonNumber.make(1),
}

// The lesson with an answer block after the freeform one, and its answer.
const WITH_ORDER = {
  text: `${LESSON}\n\`\`\`custom id=order answer\n<ol id="steps"></ol>\n\`\`\`\n`,
  answers: { f1: { text: 'fn len…', revealed: false }, order: { value: [3, 1, 0, 2] } },
}

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
}

const TURN_ENDED: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Hola' },
  { _tag: 'TextDelta', text: ', ¿para qué?' },
  { _tag: 'TurnEnded', reason: 'completed' },
]

const REJOIN = {
  text: 'Today is 2026-12-20. Your earlier session with this learner was lost; the conversation so far follows.\nThe learner wants to learn: Rust para firmware',
}

const NUDGE = { text: 'Please continue where you left off.' }

const CRASHED: ProviderEvent = {
  _tag: 'TurnEnded',
  reason: 'failed',
  kind: 'crash',
  message: 'The CLI exited.',
  retryAt: Option.none(),
}

const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Hola' },
]

describe('finishLessonController', () => {
  describe("given lesson 1 in progress on the learner's turn", () => {
    it.effect('should freeze the lesson, send the answers and move the Dojo to reviewing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds)

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const listed = (yield* listDojosController({})).body as ReadonlyArray<DojoDto>
        expect({
          response,
          progress: yield* storedProgress(dojoId),
          received: (yield* provider.sessions).map((session) => session.received.at(-1)),
          phase: listed.map((dojo) => dojo.phase),
        }).toEqual({
          response: { status: 200, body: {} },
          progress: [
            LessonProgressMother.create({
              ...ANSWERS,
              sessionId: yield* liveSessionId(dojoId),
              finished: true,
              finishedAt: Option.some(DateTime.makeUnsafe('2026-12-20T10:00:00.000Z')),
            }),
          ],
          received: [FINISH],
          phase: ['reviewing'],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should refuse to finish it twice, sending nothing more', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds)
        yield* finishLessonController({ dojoId, number: 1 })
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const before = (yield* provider.sessions).map((session) => session.received)

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
        }).toEqual({
          response: { status: 409, body: { _tag: 'LessonFinished' } },
          received: before,
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should record the answers as the lesson finished, which the chat marks', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds)

        // When
        yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const events = yield* InMemoryClientEventRepository.InMemoryClientEventStore
        const transcript = (yield* getTranscriptController({ dojoId })).body as {
          items: ReadonlyArray<unknown>
        }
        expect({
          recorded: (yield* transcriptEntries()).slice(4),
          pushed: (yield* SubscriptionRef.get(events.published)).slice(4),
          items: transcript.items,
        }).toEqual({
          recorded: [
            entryAt(5, { _tag: 'LessonFinished', number: LessonNumber.make(1), text: FINISH.text }),
            entryAt(6, { _tag: 'TurnChanged', turn: 'tutor' }),
          ],
          pushed: [
            { topic: 'dojo', event: { _tag: 'LessonFinished', dojoId, seq: 5, number: 1 } },
            { topic: 'dojo', event: { _tag: 'TurnChanged', dojoId, seq: 6, turn: 'tutor' } },
          ],
          items: [
            { kind: 'message', role: 'tutor', text: 'Hola, ¿para qué?' },
            { kind: 'event', text: 'Lesson 1 finished' },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should give a fresh session the answers, should the session be lost', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)
        yield* TestClock.setTime(FINISHED_AT.epochMilliseconds)
        yield* finishLessonController({ dojoId, number: 1 })
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.emit([CRASHED])
        yield* InMemoryClientEventRepository.awaitPublished(8)
        yield* provider.script([{ _tag: 'ResumeFailed' }])

        // When
        yield* retryTurnController({ dojoId })

        // Then
        const sessions = yield* provider.awaitSessions((all) => (all[2]?.sends.length ?? 0) > 0)
        expect(sessions.at(-1)?.sends).toEqual([
          [
            REJOIN,
            {
              text: `Earlier conversation:\n\nTutor: Hola, ¿para qué?\nLearner: ${FINISH.text}`,
            },
            NUDGE,
          ],
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given lesson 1 in progress with an answer block', () => {
    it.effect('should send the answer the block recorded', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4, WITH_ORDER)

        // When
        yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect((yield* provider.sessions).map((session) => session.received.at(-1))).toEqual([
          { ...FINISH, text: finishText({ id: 'order', type: 'custom', answer: [3, 1, 0, 2] }) },
        ])
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should mark it unanswered when it recorded nothing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4, {
          ...WITH_ORDER,
          answers: { f1: { text: 'fn len…', revealed: false } },
        })

        // When
        yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect((yield* provider.sessions).map((session) => session.received.at(-1))).toEqual([
          { ...FINISH, text: finishText({ id: 'order', type: 'custom', unanswered: true }) },
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given lesson 1 in progress during the tutor's turn", () => {
    it.effect('should finish it and queue the answers for when the turn ends', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(OPEN_TURN, 2)

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        const last = (yield* Ref.get(transcript.lines)).at(-1)?.entry.event
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          last: last?._tag === 'MessageQueued' ? { ...last, id: 'queued' } : last,
        }).toEqual({
          response: { status: 200, body: {} },
          received: [[KICKOFF]],
          last: {
            _tag: 'MessageQueued',
            id: 'queued',
            text: FINISH.text,
            from: 'app',
            lessonFinished: LessonNumber.make(1),
          },
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should mark the lesson finished in the chat once the answers went', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(OPEN_TURN, 2)
        yield* finishLessonController({ dojoId, number: 1 })
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore

        // When
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* InMemoryClientEventRepository.awaitPublished(6)

        // Then
        const transcript = (yield* getTranscriptController({ dojoId })).body as {
          items: ReadonlyArray<unknown>
          queued: ReadonlyArray<unknown>
        }
        expect({
          received: (yield* provider.sessions).map((session) => session.received),
          items: transcript.items,
          queued: transcript.queued,
        }).toEqual({
          received: [[KICKOFF, FINISH]],
          items: [
            { kind: 'message', role: 'tutor', text: 'Hola' },
            { kind: 'event', text: 'Lesson 1 finished' },
          ],
          queued: [],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should refuse to delete the queued answers, which still go', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(OPEN_TURN, 2)
        yield* finishLessonController({ dojoId, number: 1 })
        const id = yield* queuedId()

        // When
        const response = yield* deleteQueuedMessageController({ dojoId, id })

        // Then
        const transcript = (yield* getTranscriptController({ dojoId })).body as {
          queued: ReadonlyArray<unknown>
        }
        expect({ response, queued: transcript.queued }).toEqual({
          response: { status: 409, body: { _tag: 'MessageNotDeletable' } },
          queued: [
            { id, segments: [{ _tag: 'Text', text: FINISH.text }], from: 'app', lessonFinished: 1 },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given the app quit with the answers queued, and no connection at the next launch', () => {
    it.effect('should fail the turn with Try again, keeping the answers queued', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const dojoId = yield* Effect.gen(function* () {
          const dojoId = yield* studying(OPEN_TURN, 2)
          yield* finishLessonController({ dojoId, number: 1 })
          return dojoId
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder)),
        )

        // Then
        const body = response.body as {
          items: ReadonlyArray<unknown>
          queued: ReadonlyArray<unknown>
        }
        expect({ last: body.items.at(-1), queued: body.queued }).toEqual({
          last: { kind: 'failure', failure: 'connection', retryAt: null },
          queued: [
            {
              id: expect.any(String),
              segments: [{ _tag: 'Text', text: FINISH.text }],
              from: 'app',
              lessonFinished: 1,
            },
          ],
        })
      }),
    )
  })

  describe('given the app quit with the answers queued, and no Claude Code at the next launch', () => {
    it.effect('should fail the turn for want of it, keeping the answers queued', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const dojoId = yield* Effect.gen(function* () {
          const dojoId = yield* studying(OPEN_TURN, 2)
          yield* finishLessonController({ dojoId, number: 1 })
          return dojoId
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const response = yield* getTranscriptController({ dojoId }).pipe(
          Effect.provide(fsFakes(folder, { connected: true, claudeCode: 'missing' })),
        )

        // Then
        const body = response.body as {
          items: ReadonlyArray<unknown>
          queued: ReadonlyArray<{ lessonFinished: unknown }>
        }
        expect({
          last: body.items.at(-1),
          queued: body.queued.map((message) => message.lessonFinished),
        }).toEqual({
          last: { kind: 'failure', failure: 'provider-unavailable', retryAt: null },
          queued: [1],
        })
      }),
    )
  })

  describe("given the app quit with the answers and a learner's message queued", () => {
    it.effect("should send the learner's message and the answers on the next launch", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const { dojoId, mine } = yield* Effect.gen(function* () {
          const dojoId = yield* studying(OPEN_TURN, 2)
          const sent = yield* sendMessageController({
            dojoId,
            segments: [{ _tag: 'Text', text: 'Y en no_std?' }],
          })
          yield* finishLessonController({ dojoId, number: 1 })
          return { dojoId, mine: (sent.body as { queued: { id: string } }).queued.id }
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { sessions, recorded } = yield* Effect.gen(function* () {
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          const sessions = yield* provider.awaitSessions((all) => all.length === 1)
          yield* InMemoryClientEventRepository.awaitPublished(2)
          return { sessions, recorded: yield* liveTranscript(dojoId) }
        }).pipe(Effect.provide(fsFakes(folder, { connected: true })))

        // Then
        const app = recorded.find(
          ({ event }) => event._tag === 'MessageQueued' && event.from === 'app',
        )
        expect({
          sessions: sessions.map(({ spec, sends }) => ({ resume: spec.resume, sends })),
          last: recorded.slice(-4).map(({ event }) => event),
        }).toEqual({
          sessions: [{ resume: Option.some('n1'), sends: [[{ text: 'Y en no_std?' }, FINISH]] }],
          last: [
            { _tag: 'TurnEnded', reason: 'stopped-on-quit' },
            { _tag: 'QueuedMessageSent', id: mine },
            {
              _tag: 'QueuedMessageSent',
              id: app?.event._tag === 'MessageQueued' ? app.event.id : undefined,
            },
            { _tag: 'TurnChanged', turn: 'tutor' },
          ],
        })
      }),
    )
  })

  describe('given the answers queued in a Dojo archived before the app quit', () => {
    it.effect('should skip sending them on the next launch, keeping them queued', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const dojoId = yield* Effect.gen(function* () {
          const dojoId = yield* studying(OPEN_TURN, 2)
          yield* finishLessonController({ dojoId, number: 1 })
          yield* archiveDojoController({ dojoId })
          return dojoId
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { sessions, transcript } = yield* Effect.gen(function* () {
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          return {
            sessions: yield* provider.sessions,
            transcript: (yield* getTranscriptController({ dojoId })).body as {
              queued: ReadonlyArray<unknown>
            },
          }
        }).pipe(Effect.provide(fsFakes(folder, { connected: true })))

        // Then
        expect({ sessions, queued: transcript.queued }).toEqual({
          sessions: [],
          queued: [
            {
              id: expect.any(String),
              segments: [{ _tag: 'Text', text: FINISH.text }],
              from: 'app',
              lessonFinished: 1,
            },
          ],
        })
      }),
    )
  })

  describe('given the answers queued in a Dojo archived, then restored', () => {
    it.effect('should send them to the tutor on restore, resuming its session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(OPEN_TURN, 2)
        yield* finishLessonController({ dojoId, number: 1 })
        yield* archiveDojoController({ dojoId })

        // When
        const response = yield* restoreDojoController({ dojoId })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const sessions = yield* provider.awaitSessions((all) => (all[1]?.sends.length ?? 0) > 0)
        const transcript = (yield* getTranscriptController({ dojoId })).body as {
          queued: ReadonlyArray<unknown>
        }
        expect({
          response,
          sessions: sessions.map(({ spec, sends }) => ({ resume: spec.resume, sends })),
          queued: transcript.queued,
        }).toEqual({
          response: { status: 200, body: {} },
          sessions: [
            { resume: Option.none(), sends: [[KICKOFF]] },
            { resume: Option.some('n1'), sends: [[FINISH]] },
          ],
          queued: [],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a closed session and no Claude Code on this Mac', () => {
    it.effect('should fail for want of it, sending nothing and leaving the lesson open', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(
          [{ _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }, CRASHED],
          3,
        )
        yield* removeClaudeCode()

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          finished: (yield* storedProgress(dojoId)).map((progress) => progress.finished),
        }).toEqual({
          response: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          received: [[KICKOFF]],
          finished: [false],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a Dojo archived on the learner's turn", () => {
    it.effect('should fail to finish the lesson, sending nothing and leaving it open', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)
        yield* archiveDojoController({ dojoId })

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          finished: (yield* storedProgress(dojoId)).map((progress) => progress.finished),
        }).toEqual({
          response: { status: 409, body: { _tag: 'DojoArchived' } },
          received: [[KICKOFF]],
          finished: [false],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a lesson not published', () => {
    it.effect('should fail as not found, sending nothing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* studying(TURN_ENDED, 4)

        // When
        const response = yield* finishLessonController({ dojoId, number: 2 })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
        }).toEqual({
          response: { status: 404, body: { _tag: 'LessonNotFound' } },
          received: [[KICKOFF]],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a Dojo that doesn't exist", () => {
    it.effect('should fail as not found', () =>
      Effect.gen(function* () {
        // When
        const response = yield* finishLessonController({
          dojoId: '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d',
          number: 1,
        })

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: 'DojoNotFound' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a request without a lesson number', () => {
    it.effect('should fail as an invalid request', () =>
      Effect.gen(function* () {
        // When
        const response = yield* finishLessonController({
          dojoId: '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d',
        })

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: 'InvalidRequest' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given the progress cannot be read', () => {
    it.effect('should fail as an internal error', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')
        yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
          Ref.set(store.dojos, [DojoMother.create({ id: dojoId })]),
        )

        // When
        const response = yield* finishLessonController({ dojoId, number: 1 })

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: 'InternalError' } })
      }).pipe(Effect.provide(failingProgress())),
    )
  })
})

function fakes() {
  return withProgress(InMemoryLessonProgressRepository.layer)
}

// The Dojos and transcripts on disk, so a second layer reads them as a new launch does; it finds
// a connection in use when `connected`, and no Claude Code when that is `missing`.
function fsFakes(
  folder: string,
  options: { readonly connected?: boolean; readonly claudeCode?: 'missing' } = {},
) {
  const seeded = Layer.effectDiscard(
    Effect.gen(function* () {
      if (options.connected === true) yield* connect()
      if (options.claudeCode === 'missing') yield* removeClaudeCode()
    }),
  )
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(seeded),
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
        InMemoryReferenceRepository.layer,
        InMemoryLessonFileRepository.layer,
        InMemoryLessonProgressRepository.layer,
      ),
    ),
  )
}

function failingProgress() {
  return withProgress(InMemoryLessonProgressRepository.layerFailing)
}

function withProgress<A, R>(progress: Layer.Layer<A, never, R>) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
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
        progress,
      ),
    ),
  )
}
// The Finish message for the lesson's answers, with `order`'s entry after them.
function finishText(order: object) {
  return [
    'The learner finished lesson 1. Their answers, by block:',
    '',
    '```json',
    JSON.stringify(
      [
        { id: 'w1', type: 'quiz', picks: [2, 1], gotIt: true },
        { id: 'q2', type: 'quiz', unanswered: true },
        { id: 'f1', type: 'freeform', text: 'fn len…', revealed: false },
        order,
      ],
      null,
      2,
    ),
    '```',
  ].join('\n')
}

// A Dojo whose live session's tutor played `events`, with lesson 1 published by that session and
// answered as ANSWERS says, or as `lesson` has it; `published` counts the client events those make.
const studying = Effect.fn(function* (
  events: ReadonlyArray<ProviderEvent>,
  published: number,
  lesson: { readonly text: string; readonly answers: LessonProgress['answers'] } = {
    text: LESSON,
    answers: ANSWERS.answers,
  },
) {
  yield* TestClock.setTime(CREATED_AT.epochMilliseconds)
  yield* connect()
  yield* InMemoryProviderRepository.InMemoryProviderStore.use((store) => store.script(events))
  const response = yield* createDojoController({ topic: 'Rust para firmware' })
  const dojoId = DojoId.make((response.body as DojoDto).id)
  yield* InMemoryClientEventRepository.awaitPublished(published)
  yield* InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(
      store.lessons,
      new Map([
        [
          dojoId,
          [
            new LessonFile({
              number: LessonNumber.make(1),
              fileName: '0001-ownership.md',
              text: lesson.text,
            }),
          ],
        ],
      ]),
    ),
  )
  const sessionId = yield* liveSessionId(dojoId)
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(
      store.progress,
      new Map([
        [dojoId, [LessonProgressMother.create({ ...ANSWERS, answers: lesson.answers, sessionId })]],
      ]),
    ),
  )
  return dojoId
})

const connect = () =>
  InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
    Ref.set(
      store.connection,
      new Connection({ inUse: Option.some('claude-code'), apiKey: Option.none() }),
    ),
  )

const removeClaudeCode = () =>
  InMemoryProviderRepository.InMemoryProviderStore.use((store) =>
    Ref.set(store.claudeCode, ClaudeCodeMother.missing()),
  )

const transcriptEntries = () =>
  InMemoryTranscriptRepository.InMemoryTranscriptStore.use((store) =>
    Effect.map(Ref.get(store.lines), (lines) => lines.map((line) => line.entry)),
  )

const liveTranscript = Effect.fn(function* (dojoId: DojoId) {
  return yield* (yield* TranscriptRepository).read(dojoId, yield* liveSessionId(dojoId))
})

const queuedId = Effect.fn(function* () {
  const queued = (yield* transcriptEntries()).find(({ event }) => event._tag === 'MessageQueued')
  return queued?.event._tag === 'MessageQueued' ? queued.event.id : undefined
})

function entryAt(seq: number, event: TranscriptEntry['event']) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: FINISHED_AT, event })
}

function temporaryFolder() {
  return Effect.acquireRelease(
    Effect.promise(() => mkdtemp(join(tmpdir(), 'dojo-finish-'))),
    (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
  )
}

const liveSessionId = Effect.fn(function* (dojoId: DojoId) {
  const dojo = yield* (yield* DojoRepository).get(dojoId)
  return Option.getOrThrow(Option.flatMap(dojo, (found) => found.liveSession)).id
})

const storedProgress = (dojoId: DojoId) =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.get(store.progress).pipe(
      Effect.map((all): ReadonlyArray<LessonProgress> => all.get(dojoId) ?? []),
    ),
  )
