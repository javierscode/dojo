import * as Api from '@dojo/api-schema'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'

import { Transcript } from '@/domain/entities/transcript.entity'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { MessageAlreadySentException } from '@/domain/exceptions/message-already-sent.exception'
import { NothingToRetryException } from '@/domain/exceptions/nothing-to-retry.exception'
import { TutorNotWorkingException } from '@/domain/exceptions/tutor-not-working.exception'
import { type SendOutcome, SessionRepository } from '@/domain/repositories/session.repository'
import { decode, type Invoke, send, unexpected } from '@/infrastructure/ipc-transport'

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    SessionRepository,
    SessionRepository.of({
      transcript: (dojoId, sessionId) =>
        send(invoke, 'session.getTranscript', {
          dojoId,
          ...(sessionId === undefined ? {} : { sessionId }),
        } satisfies Api.GetTranscriptRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.TranscriptDto, response.body).pipe(
                  Effect.map((dto) => new Transcript(dto)),
                )
              : Effect.fail(unexpected(response)),
          ),
        ),
      // Never retried: main may have passed the message on before a slow answer timed out.
      send: (input) =>
        send(
          invoke,
          'session.send',
          { dojoId: input.dojoId, segments: input.message } satisfies Api.SendMessageRequestDto,
          // Main may reopen the session first, on whichever Claude CLI it finds.
          { retry: false, timeout: '30 seconds' },
        ).pipe(Effect.flatMap(toSendOutcome)),
      deleteQueued: (input) =>
        send(invoke, 'session.deleteQueued', {
          dojoId: input.dojoId,
          id: input.id,
        } satisfies Api.DeleteQueuedMessageRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 409
              ? decode(Api.MessageAlreadySentErrorDto, response.body).pipe(
                  Effect.flatMap(() => Effect.fail(new MessageAlreadySentException())),
                )
              : toVoid(response),
          ),
        ),
      stop: (dojoId) =>
        send(invoke, 'session.stop', { dojoId } satisfies Api.StopTurnRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 409
              ? decode(Api.TutorNotWorkingErrorDto, response.body).pipe(
                  Effect.flatMap(() => Effect.fail(new TutorNotWorkingException())),
                )
              : toVoid(response),
          ),
        ),
      // Never retried: main may have reopened the session before a slow answer timed out.
      retry: (dojoId) =>
        send(invoke, 'session.retry', { dojoId } satisfies Api.RetryTurnRequestDto, {
          retry: false,
          // Main may reopen the session first, on whichever Claude CLI it finds.
          timeout: '30 seconds',
        }).pipe(
          Effect.flatMap((response) =>
            response.status === 409
              ? decode(Api.NothingToRetryErrorDto, response.body).pipe(
                  Effect.flatMap(() => Effect.fail(new NothingToRetryException())),
                )
              : toVoid(response),
          ),
        ),
    }),
  )

const toVoid = (response: { status: number; body: unknown }) =>
  response.status === 200 ? Effect.void : Effect.fail(unexpected(response))

const toSendOutcome = (response: {
  status: number
  body: unknown
}): Effect.Effect<SendOutcome, InfrastructureException> => {
  switch (response.status) {
    case 200:
      return decode(Api.SendMessageResponseDto, response.body).pipe(
        Effect.map((dto) => ({ _tag: 'Sent', seq: dto.seq })),
      )
    case 202:
      return decode(Api.SendMessageQueuedResponseDto, response.body).pipe(
        Effect.map((dto) => ({ _tag: 'Queued', id: dto.queued.id })),
      )
    default:
      return Effect.fail(unexpected(response))
  }
}
