import * as Api from '@dojo/api-schema'
import { Effect, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { sendMessage } from '@/application/use-cases/session/send-message.use-case'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'
import { Message } from '@/domain/value-objects/message.vo'

export const sendMessageController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  decodeRequest(input).pipe(
    Effect.flatMap(sendMessage),
    Effect.map((outcome) =>
      outcome._tag === 'Sent'
        ? { status: 200, body: { seq: outcome.seq } satisfies Api.SendMessageResponseDto }
        : {
            status: 202,
            body: { queued: { id: outcome.id } } satisfies Api.SendMessageQueuedResponseDto,
          },
    ),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
        }),
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: 'DojoNotFound' } satisfies Api.DojoNotFoundErrorDto,
        }),
      DojoArchivedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'DojoArchived' } satisfies Api.DojoArchivedErrorDto,
        }),
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('session.send failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const decodeRequest = (input: unknown) =>
  Schema.decodeUnknownEffect(Api.SendMessageRequestDto)(input).pipe(
    Effect.flatMap(({ dojoId, segments }) =>
      Effect.map(decodeMessage(segments), (message) => ({ dojoId, message })),
    ),
  )

const decodeMessage = Schema.decodeUnknownEffect(Message)
