import * as Api from '@dojo/api-schema'
import { Effect, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { retryTurn } from '@/application/use-cases/session/retry-turn.use-case'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'

export const retryTurnController = (
  input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, DojoRepository | SessionSupervisor> =>
  decodeRequest(input).pipe(
    Effect.flatMap(retryTurn),
    Effect.as({ status: 200, body: {} satisfies Api.RetryTurnResponseDto }),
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
      NothingToRetryException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'NothingToRetry' } satisfies Api.NothingToRetryErrorDto,
        }),
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('session.retry failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const decodeRequest = Schema.decodeUnknownEffect(Api.RetryTurnRequestDto)
