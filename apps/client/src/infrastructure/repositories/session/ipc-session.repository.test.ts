import * as Api from '@dojo/api-schema'
import { DojoId, LessonNumber, Seq } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import * as Fiber from 'effect/Fiber'
import { TestClock } from 'effect/testing'

import type { Transcript } from '@/domain/entities/transcript.entity'
import { SessionRepository } from '@/domain/repositories/session.repository'
import type { Message } from '@/domain/value-objects/message.vo'
import type { Invoke } from '@/infrastructure/ipc-transport'

import { layer } from './ipc-session.repository'
import { type MainState, sessionRepositoryConformance } from './session.repository.conformance'

sessionRepositoryConformance((main: MainState) => layer(stubMain(main)))

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')

const WHY_IT_FAILS: Message = [
  { _tag: 'Text', text: '¿Por qué ' },
  {
    _tag: 'Passage',
    text: 'let b = a; mueve el String',
    source: { _tag: 'LessonBlock', lesson: LessonNumber.make(4), blockId: 'w1', label: 'quiz 01' },
  },
  { _tag: 'Text', text: ' falla?' },
]

describe('IpcSessionRepository', () => {
  describe('given a message quoting a passage', () => {
    it.effect('should send its segments as written', () =>
      Effect.gen(function* () {
        // Given
        const bodies: Array<unknown> = []
        const sessions = yield* SessionRepository.pipe(
          Effect.provide(
            layer(async (_channel, body) => {
              bodies.push(body)
              return {
                status: 200,
                body: { seq: Seq.make(6) } satisfies Api.SendMessageResponseDto,
              }
            }),
          ),
        )

        // When
        yield* sessions.send({ dojoId: RUST, message: WHY_IT_FAILS })

        // Then
        expect(bodies).toEqual([{ dojoId: RUST, segments: WHY_IT_FAILS }])
      }),
    )
  })

  describe('given main never answers a send', () => {
    it.effect('should fail to send once, so a slow send never reaches the tutor twice', () =>
      Effect.gen(function* () {
        // Given
        let attempts = 0
        const sessions = yield* SessionRepository.pipe(
          Effect.provide(
            layer(() => {
              attempts += 1
              return new Promise(() => {})
            }),
          ),
        )

        // When
        const fiber = yield* Effect.forkChild(
          Effect.flip(sessions.send({ dojoId: RUST, message: [{ _tag: 'Text', text: 'x' }] })),
        )
        yield* TestClock.adjust('1 minute')
        const error = yield* Fiber.join(fiber)

        // Then
        expect({ attempts, error: error._tag }).toEqual({
          attempts: 1,
          error: 'InfrastructureException',
        })
      }),
    )
  })

  describe('given main never answers a transcript read', () => {
    it.effect('should fail to read after 3 attempts', () =>
      Effect.gen(function* () {
        // Given
        let attempts = 0
        const sessions = yield* SessionRepository.pipe(
          Effect.provide(
            layer(() => {
              attempts += 1
              return new Promise(() => {})
            }),
          ),
        )

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(sessions.transcript(RUST)))
        yield* TestClock.adjust('1 minute')
        const error = yield* Fiber.join(fiber)

        // Then
        expect({ attempts, error: error._tag }).toEqual({
          attempts: 3,
          error: 'InfrastructureException',
        })
      }),
    )
  })
})

// Main's side of the channels, answering with the API's DTOs.
function stubMain(main: MainState): Invoke {
  const transcripts = new Map<string, Api.TranscriptDto>(
    [...main.transcripts].map(([id, transcript]) => [id, toDto(transcript)]),
  )
  const dojoNotFound = {
    status: 404,
    body: { _tag: 'DojoNotFound' } satisfies Api.DojoNotFoundErrorDto,
  }
  const claudeCodeUnavailable = {
    status: 409,
    body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
  }
  return async (channel, body) => {
    switch (channel) {
      case 'session.getTranscript': {
        const { dojoId, sessionId } = body as Api.GetTranscriptRequestDto
        if (sessionId !== undefined) {
          const earlier = main.sessions?.get(dojoId)?.get(sessionId)
          return earlier === undefined
            ? {
                status: 404,
                body: { _tag: 'SessionNotFound' } satisfies Api.SessionNotFoundErrorDto,
              }
            : { status: 200, body: toDto(earlier) }
        }
        const transcript = transcripts.get(dojoId)
        return transcript === undefined ? dojoNotFound : { status: 200, body: transcript }
      }
      case 'session.send': {
        const { dojoId, segments } = body as Api.SendMessageRequestDto
        const transcript = transcripts.get(dojoId)
        if (transcript === undefined) return dojoNotFound
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        if (transcript.turn === 'tutor') {
          const id = Api.QueuedMessageId.make(crypto.randomUUID())
          transcripts.set(dojoId, {
            ...transcript,
            seq: Seq.make(transcript.seq + 1),
            queued: [...transcript.queued, { id, segments, from: 'learner', lessonFinished: null }],
          })
          return {
            status: 202,
            body: { queued: { id } } satisfies Api.SendMessageQueuedResponseDto,
          }
        }
        const seq = Seq.make(transcript.seq + 2)
        transcripts.set(dojoId, {
          ...transcript,
          seq,
          turn: 'tutor',
          items: [...transcript.items, { kind: 'message', role: 'learner', segments }],
        })
        return { status: 200, body: { seq } satisfies Api.SendMessageResponseDto }
      }
      case 'session.deleteQueued': {
        const { dojoId, id } = body as Api.DeleteQueuedMessageRequestDto
        const transcript = transcripts.get(dojoId)
        if (transcript === undefined) return dojoNotFound
        if (!transcript.queued.some((message) => message.id === id))
          return {
            status: 409,
            body: { _tag: 'MessageAlreadySent' } satisfies Api.MessageAlreadySentErrorDto,
          }
        transcripts.set(dojoId, {
          ...transcript,
          seq: Seq.make(transcript.seq + 1),
          queued: transcript.queued.filter((message) => message.id !== id),
        })
        return { status: 200, body: {} satisfies Api.DeleteQueuedMessageResponseDto }
      }
      case 'session.stop': {
        const { dojoId } = body as Api.StopTurnRequestDto
        const transcript = transcripts.get(dojoId)
        if (transcript === undefined) return dojoNotFound
        return transcript.turn === 'tutor'
          ? { status: 200, body: {} satisfies Api.StopTurnResponseDto }
          : {
              status: 409,
              body: { _tag: 'TutorNotWorking' } satisfies Api.TutorNotWorkingErrorDto,
            }
      }
      case 'session.retry': {
        const { dojoId } = body as Api.RetryTurnRequestDto
        const transcript = transcripts.get(dojoId)
        if (transcript === undefined) return dojoNotFound
        if (transcript.turn === 'tutor' || transcript.items.at(-1)?.kind !== 'failure')
          return {
            status: 409,
            body: { _tag: 'NothingToRetry' } satisfies Api.NothingToRetryErrorDto,
          }
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        transcripts.set(dojoId, {
          ...transcript,
          seq: Seq.make(transcript.seq + 1),
          turn: 'tutor',
        })
        return { status: 200, body: {} satisfies Api.RetryTurnResponseDto }
      }
      default:
        return { status: 500, body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto }
    }
  }
}

function toDto(transcript: Transcript): Api.TranscriptDto {
  return {
    seq: transcript.seq,
    turn: transcript.turn,
    items: transcript.items,
    queued: transcript.queued,
    tutorWriting: transcript.tutorWriting,
    previous: transcript.previous,
  }
}
