import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import {
  type DojoDto,
  DojoId,
  LessonNumber,
  ModelId,
  QueuedMessageId,
  type SendMessageQueuedResponseDto,
  Seq,
  type TranscriptDto,
} from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { DateTime, Effect, Layer, Option, Ref, SubscriptionRef } from 'effect'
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

import { getTranscriptController } from './get-transcript.controller'
import { sendMessageController } from './send-message.controller'

const AT = DateTime.makeUnsafe('2026-12-20T12:00:00Z')

const KICKOFF = {
  text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware",
}

describe('sendMessageController', () => {
  describe("given a valid request on the learner's turn", () => {
    it.effect('should send the message to the tutor and keep it in the transcript', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([
          { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
          { _tag: 'TextDelta', text: 'Hola' },
          { _tag: 'TextDelta', text: ', ¿para qué?' },
          { _tag: 'TurnEnded', reason: 'completed' },
        ])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(4)

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const sessions = yield* provider.sessions
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        const clientEvents = yield* InMemoryClientEventRepository.InMemoryClientEventStore
        expect({
          response,
          received: sessions.map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry),
          pushed: (yield* SubscriptionRef.get(clientEvents.published)).slice(4),
        }).toEqual({
          response: { status: 200, body: { seq: 6 } },
          received: [[KICKOFF, { text: 'Para un ESP32' }]],
          transcript: [
            entry(1, { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }),
            entry(2, { _tag: 'TutorTextDelta', text: 'Hola' }),
            entry(3, { _tag: 'TutorTextDelta', text: ', ¿para qué?' }),
            entry(4, { _tag: 'TurnChanged', turn: 'learner' }),
            entry(5, { _tag: 'LearnerMessage', text: 'Para un ESP32' }),
            entry(6, { _tag: 'TurnChanged', turn: 'tutor' }),
          ],
          pushed: [
            {
              topic: 'dojo',
              event: {
                _tag: 'LearnerMessage',
                dojoId,
                seq: 5,
                segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
              },
            },
            { topic: 'dojo', event: { _tag: 'TurnChanged', dojoId, seq: 6, turn: 'tutor' } },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a provider updated on the learner's turn", () => {
    it.effect('should resume the session on the new version and send the message there', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.update

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: '¿Y ahora?' }],
        })

        // Then
        expect({ response, sessions: yield* sessionsOf(provider) }).toEqual({
          response: { status: 200, body: { seq: 4 } },
          sessions: [
            { resume: Option.none(), sends: [[KICKOFF]], closed: true },
            { resume: Option.some('n1'), sends: [[{ text: '¿Y ahora?' }]], closed: false },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a provider updated while the tutor works, with a message queued', () => {
    it.effect('should let the turn end, then send it on a session of the new version', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(OPEN_TURN)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.update
        yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Y en no_std?' }],
        })
        const whileWorking = yield* sessionsOf(provider)

        // When
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* InMemoryClientEventRepository.awaitPublished(6)

        // Then
        expect({ whileWorking, sessions: yield* sessionsOf(provider) }).toEqual({
          whileWorking: [{ resume: Option.none(), sends: [[KICKOFF]], closed: false }],
          sessions: [
            { resume: Option.none(), sends: [[KICKOFF]], closed: true },
            { resume: Option.some('n1'), sends: [[{ text: 'Y en no_std?' }]], closed: false },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message quoting a passage of a lesson', () => {
    it.effect('should send the passage to the tutor inline, tagged with its lesson and block', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        const response = yield* sendMessageController({ dojoId, segments: WHY_IT_FAILS })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
        }).toEqual({
          response: { status: 200, body: { seq: 4 } },
          received: [
            [
              KICKOFF,
              {
                text: '¿Por qué <passage lesson="4" block="w1">let b = a; mueve el String</passage> falla?',
              },
            ],
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect("should keep the message's segments in the transcript", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        yield* sendMessageController({ dojoId, segments: WHY_IT_FAILS })

        // Then
        expect(yield* getTranscriptController({ dojoId })).toEqual({
          status: 200,
          body: {
            seq: 4,
            turn: 'tutor',
            items: [{ kind: 'message', role: 'learner', segments: WHY_IT_FAILS }],
            queued: [],
            tutorWriting: false,
            previous: null,
          },
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect("should escape the passage's text", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        yield* sendMessageController({
          dojoId,
          segments: [
            {
              _tag: 'Passage',
              text: 'Vec<&str>',
              source: { _tag: 'LessonBlock', lesson: 4, blockId: 'prose', label: 'text' },
            },
          ],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect((yield* provider.sessions).map((session) => session.received)).toEqual([
          [KICKOFF, { text: '<passage lesson="4" block="prose">Vec&lt;&amp;str&gt;</passage>' }],
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message quoting a passage of the Mission', () => {
    it.effect("should send the passage to the tutor inline, tagged as the Mission's", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        yield* sendMessageController({
          dojoId,
          segments: [
            { _tag: 'Text', text: '¿Esto incluye ' },
            {
              _tag: 'Passage',
              text: 'Un sensor por I2C.',
              source: { _tag: 'View', view: 'mission' },
            },
            { _tag: 'Text', text: '?' },
          ],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect((yield* provider.sessions).map((session) => session.received)).toEqual([
          [
            KICKOFF,
            { text: '¿Esto incluye <passage source="mission">Un sensor por I2C.</passage>?' },
          ],
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message quoting a passage of a reference', () => {
    it.effect("should send the passage to the tutor inline, tagged with the reference's slug", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(REPLIED)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        yield* sendMessageController({
          dojoId,
          segments: [
            {
              _tag: 'Passage',
              text: 'Un valor, un dueño.',
              source: {
                _tag: 'View',
                view: 'reference',
                slug: 'ownership',
                title: 'Ownership cheat sheet',
              },
            },
          ],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect((yield* provider.sessions).map((session) => session.received)).toEqual([
          [
            KICKOFF,
            { text: '<passage source="reference:ownership">Un valor, un dueño.</passage>' },
          ],
        ])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given the tutor's turn is still open", () => {
    it.effect('should queue the message, keeping it from the tutor', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(OPEN_TURN)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Y en no_std?' }],
        })

        // Then
        const id = queuedIdOf(response)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        const clientEvents = yield* InMemoryClientEventRepository.InMemoryClientEventStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry),
          pushed: (yield* SubscriptionRef.get(clientEvents.published)).slice(2),
        }).toEqual({
          response: { status: 202, body: { queued: { id } } },
          received: [[KICKOFF]],
          transcript: [
            entry(1, { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }),
            entry(2, { _tag: 'TutorTextDelta', text: 'Hola' }),
            entry(3, { _tag: 'MessageQueued', id, text: 'Y en no_std?', from: 'learner' }),
          ],
          pushed: [
            {
              topic: 'dojo',
              event: {
                _tag: 'MessageQueued',
                dojoId,
                seq: 3,
                id,
                segments: [{ _tag: 'Text', text: 'Y en no_std?' }],
                from: 'learner',
                lessonFinished: null,
              },
            },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a message quoting a passage, queued during the tutor's turn", () => {
    it.effect('should send the passage inline once the turn ends, keeping its segments', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(OPEN_TURN)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)
        yield* sendMessageController({ dojoId, segments: WHY_IT_FAILS })
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore

        // When
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* InMemoryClientEventRepository.awaitPublished(6)

        // Then
        const transcript = yield* getTranscriptController({ dojoId })
        expect({
          received: (yield* provider.sessions).map((session) => session.received),
          learner: (transcript.body as TranscriptDto).items.filter(
            (item) => item.kind === 'message' && item.role === 'learner',
          ),
        }).toEqual({
          received: [
            [
              KICKOFF,
              {
                text: '¿Por qué <passage lesson="4" block="w1">let b = a; mueve el String</passage> falla?',
              },
            ],
          ],
          learner: [{ kind: 'message', role: 'learner', segments: WHY_IT_FAILS }],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given two messages queued during the tutor's turn", () => {
    it.effect('should send both, in order and as one turn, when the turn ends', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(OPEN_TURN)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)
        const a = queuedIdOf(
          yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: 'a' }] }),
        )
        const b = queuedIdOf(
          yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: 'b' }] }),
        )
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore

        // When
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* InMemoryClientEventRepository.awaitPublished(8)

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        expect({
          received: (yield* provider.sessions).map((session) => session.received),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry).slice(4),
        }).toEqual({
          received: [[KICKOFF, { text: 'a' }, { text: 'b' }]],
          transcript: [
            entry(5, { _tag: 'TurnChanged', turn: 'learner' }),
            entry(6, { _tag: 'QueuedMessageSent', id: a }),
            entry(7, { _tag: 'QueuedMessageSent', id: b }),
            entry(8, { _tag: 'TurnChanged', turn: 'tutor' }),
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given the tutor's last turn failed", () => {
    it.effect('should resume the failed session and send the message there', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([
          { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
          {
            _tag: 'TurnEnded',
            reason: 'failed',
            kind: 'crash',
            message: 'The CLI stopped.',
            retryAt: Option.none(),
          },
        ])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(3)

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          sessions: (yield* provider.sessions).map(({ spec, received, closed }) => ({
            resume: spec.resume,
            received,
            closed,
          })),
        }).toEqual({
          response: { status: 200, body: { seq: 5 } },
          sessions: [
            { resume: Option.none(), received: [KICKOFF], closed: true },
            { resume: Option.some('n1'), received: [{ text: 'Para un ESP32' }], closed: false },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a closed session and no Claude Code on this Mac', () => {
    it.effect('should fail for want of it, and send once it is back', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([{ _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }, CRASHED])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(3)
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())
        const request = { dojoId, segments: [{ _tag: 'Text', text: 'Para un ESP32' }] }

        // When
        const without = yield* sendMessageController(request)
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.create())
        const back = yield* sendMessageController(request)

        // Then
        expect({ without, back, sessions: yield* sessionsOf(provider) }).toEqual({
          without: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          back: { status: 200, body: { seq: 5 } },
          sessions: [
            { resume: Option.none(), sends: [[KICKOFF]], closed: true },
            { resume: Option.some('n1'), sends: [[{ text: 'Para un ESP32' }]], closed: false },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message queued during a turn that then failed', () => {
    it.effect("should send it with the learner's next message as one turn", () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script(OPEN_TURN)
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(2)
        const queued = queuedIdOf(
          yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: 'a' }] }),
        )
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.emit([
          {
            _tag: 'TurnEnded',
            reason: 'failed',
            kind: 'crash',
            message: 'The CLI stopped.',
            retryAt: Option.none(),
          },
        ])
        yield* InMemoryClientEventRepository.awaitPublished(5)

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'b' }],
        })

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        expect({
          response,
          sends: (yield* provider.sessions).map((session) => session.sends),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry).slice(5),
        }).toEqual({
          response: { status: 200, body: { seq: 8 } },
          sends: [[[KICKOFF]], [[{ text: 'a' }, { text: 'b' }]]],
          transcript: [
            entry(6, { _tag: 'QueuedMessageSent', id: queued }),
            entry(7, { _tag: 'LearnerMessage', text: 'b' }),
            entry(8, { _tag: 'TurnChanged', turn: 'tutor' }),
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a closed session Claude never named', () => {
    it.effect('should start a fresh one with the topic and the conversation so far', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([{ _tag: 'TextDelta', text: 'Hola' }, CRASHED])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(3)

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        expect({
          response,
          sessions: (yield* provider.sessions).map(({ spec, sends, closed }) => ({
            resume: spec.resume,
            sends,
            closed,
          })),
        }).toEqual({
          response: { status: 200, body: { seq: 5 } },
          sessions: [
            { resume: Option.none(), sends: [[KICKOFF]], closed: true },
            {
              resume: Option.none(),
              sends: [
                [
                  REJOIN,
                  { text: 'Earlier conversation:\n\nTutor: Hola' },
                  { text: 'Para un ESP32' },
                ],
              ],
              closed: false,
            },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a Dojo with a session from before the app launched', () => {
    it.effect('should resume it by its native id on the first send, with the stored model', () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const dojoId = yield* Effect.gen(function* () {
          yield* connect()
          yield* script([
            { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
            { _tag: 'TextDelta', text: 'Hola, ¿para qué?' },
            { _tag: 'TurnEnded', reason: 'completed' },
          ])
          const dojoId = yield* createDojo('Rust para firmware')
          yield* InMemoryClientEventRepository.awaitPublished(3)
          const dojos = yield* DojoRepository
          const dojo = Option.getOrThrow(yield* dojos.get(dojoId))
          yield* dojos.save(dojo.withModelAndEffort(ModelId.make('sonnet'), Option.some('high')))
          return dojoId
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { openedAtLaunch, response, sessions } = yield* Effect.gen(function* () {
          yield* connect()
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          const openedAtLaunch = (yield* provider.sessions).length
          const response = yield* sendMessageController({
            dojoId,
            segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
          })
          return { openedAtLaunch, response, sessions: yield* provider.sessions }
        }).pipe(Effect.provide(fsFakes(folder)))

        // Then
        expect({
          openedAtLaunch,
          response,
          sessions: sessions.map(({ spec, received }) => ({
            resume: spec.resume,
            model: spec.model,
            effort: spec.effort,
            received,
          })),
        }).toEqual({
          openedAtLaunch: 0,
          response: { status: 200, body: { seq: 5 } },
          sessions: [
            {
              resume: Option.some('n1'),
              model: Option.some('sonnet'),
              effort: Option.some('high'),
              received: [{ text: 'Para un ESP32' }],
            },
          ],
        })
      }),
    )
  })

  describe('given a message still queued when the app quit mid-turn', () => {
    it.effect("should send it with the learner's first message after the relaunch", () =>
      Effect.gen(function* () {
        // Given
        const folder = yield* temporaryFolder()
        const { dojoId, queued } = yield* Effect.gen(function* () {
          yield* connect()
          yield* script(OPEN_TURN)
          const dojoId = yield* createDojo('Rust para firmware')
          yield* InMemoryClientEventRepository.awaitPublished(2)
          const queued = queuedIdOf(
            yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: 'a' }] }),
          )
          return { dojoId, queued }
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { response, sessions, transcript } = yield* Effect.gen(function* () {
          yield* connect()
          const response = yield* sendMessageController({
            dojoId,
            segments: [{ _tag: 'Text', text: 'b' }],
          })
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
          response: { status: 200, body: { seq: 7 } },
          sessions: [{ resume: Option.some('n1'), sends: [[{ text: 'a' }, { text: 'b' }]] }],
          transcript: [
            { seq: 3, event: { _tag: 'MessageQueued', from: 'learner', id: queued, text: 'a' } },
            { seq: 4, event: { _tag: 'TurnEnded', reason: 'stopped-on-quit' } },
            { seq: 5, event: { _tag: 'QueuedMessageSent', id: queued } },
            { seq: 6, event: { _tag: 'LearnerMessage', text: 'b' } },
            { seq: 7, event: { _tag: 'TurnChanged', turn: 'tutor' } },
          ],
        })
      }),
    )
  })

  describe('given a session to resume that Claude no longer has', () => {
    it.effect('should start a fresh one with the topic and history, then the message', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        const folder = yield* temporaryFolder()
        const dojoId = yield* Effect.gen(function* () {
          yield* connect()
          yield* script([
            { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
            searching('running'),
            searching('done'),
            { _tag: 'TurnEnded', reason: 'completed' },
          ])
          const dojoId = yield* createDojo('Rust para firmware')
          yield* InMemoryClientEventRepository.awaitPublished(4)
          yield* sendMessageController({
            dojoId,
            segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
          })
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          yield* provider.emit([
            { _tag: 'TextDelta', text: 'Hola, ¿para qué?' },
            { _tag: 'TurnEnded', reason: 'completed' },
          ])
          yield* InMemoryClientEventRepository.awaitPublished(8)
          return dojoId
        }).pipe(Effect.provide(fsFakes(folder)))

        // When
        const { response, sessions, nativeId } = yield* Effect.gen(function* () {
          yield* connect()
          yield* script([{ _tag: 'ResumeFailed' }])
          yield* script([{ _tag: 'SessionStarted', nativeId: SessionNativeId.make('n2') }])
          const response = yield* sendMessageController({
            dojoId,
            segments: [{ _tag: 'Text', text: 'Y en no_std?' }],
          })
          yield* InMemoryClientEventRepository.awaitPublished(3)
          const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
          const dojo = Option.getOrThrow(yield* (yield* DojoRepository).get(dojoId))
          return {
            response,
            sessions: yield* provider.sessions,
            nativeId: Option.flatMap(dojo.liveSession, (live) => live.nativeId),
          }
        }).pipe(Effect.provide(fsFakes(folder)))

        // Then
        expect({
          response,
          sessions: sessions.map(({ spec, sends, closed }) => ({
            resume: spec.resume,
            sends,
            closed,
          })),
          nativeId,
        }).toEqual({
          response: { status: 200, body: { seq: 10 } },
          sessions: [
            { resume: Option.some('n1'), sends: [[{ text: 'Y en no_std?' }]], closed: true },
            {
              resume: Option.none(),
              sends: [
                [
                  REJOIN,
                  {
                    text: 'Earlier conversation:\n\nLearner: Para un ESP32\nTutor: Hola, ¿para qué?',
                  },
                  { text: 'Y en no_std?' },
                ],
              ],
              closed: false,
            },
          ],
          nativeId: Option.some('n2'),
        })
      }),
    )
  })

  describe('given a session to resume that Claude no longer has, and no connection to start over', () => {
    it.effect('should fail the turn as a crash and hand it back to the learner', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([{ _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') }, CRASHED])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(3)
        yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
        })
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore
        yield* Ref.set(
          connections.connection,
          new Connection({ inUse: Option.none(), apiKey: Option.none() }),
        )
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore

        // When
        yield* provider.emit([{ _tag: 'ResumeFailed' }])
        yield* InMemoryClientEventRepository.awaitPublished(7)

        // Then
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        expect({
          sessions: (yield* provider.sessions).map(({ spec, closed }) => ({
            resume: spec.resume,
            closed,
          })),
          transcript: (yield* Ref.get(transcript.lines)).map((line) => line.entry).slice(5),
        }).toEqual({
          sessions: [
            { resume: Option.none(), closed: true },
            { resume: Option.some('n1'), closed: true },
          ],
          transcript: [
            entry(6, { _tag: 'TurnFailed', failure: 'crash', retryAt: Option.none() }),
            entry(7, { _tag: 'TurnChanged', turn: 'learner' }),
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given an archived Dojo', () => {
    it.effect('should fail to send, keeping the message from the tutor', () =>
      Effect.gen(function* () {
        // Given
        yield* TestClock.setTime(AT.epochMilliseconds)
        yield* connect()
        yield* script([...OPEN_TURN, { _tag: 'TurnEnded', reason: 'completed' }])
        const dojoId = yield* createDojo('Rust para firmware')
        yield* InMemoryClientEventRepository.awaitPublished(3)
        yield* archiveDojoController({ dojoId })

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'Para un ESP32' }],
        })

        // Then
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const transcript = yield* InMemoryTranscriptRepository.InMemoryTranscriptStore
        expect({
          response,
          received: (yield* provider.sessions).map((session) => session.received),
          last: (yield* Ref.get(transcript.lines)).at(-1)?.entry,
        }).toEqual({
          response: { status: 409, body: { _tag: 'DojoArchived' } },
          received: [[KICKOFF]],
          last: entry(3, { _tag: 'TurnChanged', turn: 'learner' }),
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given an unknown Dojo', () => {
    it.effect('should fail to send', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d'

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: 'x' }],
        })

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: 'DojoNotFound' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a message with nothing in it', () => {
    it.effect('should fail to send', () =>
      Effect.gen(function* () {
        // Given
        yield* connect()
        const dojoId = yield* createDojo('Rust para firmware')

        // When
        const response = yield* sendMessageController({
          dojoId,
          segments: [{ _tag: 'Text', text: '  \n ' }],
        })

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: 'InvalidRequest' } })
      }).pipe(Effect.provide(fakes())),
    )
  })
})

// The tutor's first reply, written and done, so the learner has the turn.
const REPLIED: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TurnEnded', reason: 'completed' },
]

const WHY_IT_FAILS = [
  { _tag: 'Text', text: '¿Por qué ' },
  {
    _tag: 'Passage',
    text: 'let b = a; mueve el String',
    source: {
      _tag: 'LessonBlock',
      lesson: LessonNumber.make(4),
      blockId: 'w1',
      label: 'quiz 01',
    },
  },
  { _tag: 'Text', text: ' falla?' },
] as const

// The tutor's first reply, still being written.
const OPEN_TURN: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: SessionNativeId.make('n1') },
  { _tag: 'TextDelta', text: 'Hola' },
]

const CRASHED: ProviderEvent = {
  _tag: 'TurnEnded',
  reason: 'failed',
  kind: 'crash',
  message: 'The CLI stopped.',
  retryAt: Option.none(),
}

function searching(status: 'running' | 'done'): ProviderEvent {
  return {
    _tag: 'ToolActivity',
    toolUseId: 't1',
    tool: 'WebSearch',
    input: { query: 'esp32 rust' },
    status,
  }
}

// The id main gave a queued message, or a stand-in when it queued none.
function queuedIdOf(response: { body: unknown }) {
  return (
    (response.body as Partial<SendMessageQueuedResponseDto>).queued?.id ??
    QueuedMessageId.make('00000000-0000-4000-8000-000000000000')
  )
}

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
    Effect.promise(() => mkdtemp(join(tmpdir(), 'dojo-send-'))),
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

const script = Effect.fn(function* (events: ReadonlyArray<ProviderEvent>) {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  yield* provider.script(events)
})

const createDojo = Effect.fn(function* (topic: string) {
  const response = yield* createDojoController({ topic })
  return DojoId.make((response.body as DojoDto).id)
})

const sessionsOf = (provider: InMemoryProviderRepository.InMemoryProviderStore['Service']) =>
  Effect.map(provider.sessions, (sessions) =>
    sessions.map(({ spec, sends, closed }) => ({ resume: spec.resume, sends, closed })),
  )

function entry(seq: number, event: TranscriptEntry['event']) {
  return new TranscriptEntry({ seq: Seq.make(seq), at: AT, event })
}

const REJOIN = {
  text: 'Today is 2026-12-20. Your earlier session with this learner was lost; the conversation so far follows.\nThe learner wants to learn: Rust para firmware',
}

// The Dojo's live transcript, read back from its folder.
const transcriptOf = Effect.fn(function* (dojoId: DojoId) {
  const dojo = Option.getOrThrow(yield* (yield* DojoRepository).get(dojoId))
  const { id } = Option.getOrThrow(dojo.liveSession)
  return yield* (yield* TranscriptRepository).read(dojoId, id)
})
