import * as Api from '@dojo/api-schema'
import { Effect, Option, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { setModelAndEffort } from '@/application/use-cases/dojo/set-model-and-effort.use-case'
import type { ConnectionRepository } from '@/domain/repositories/connection.repository'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'

export const setModelAndEffortController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  ConnectionRepository | DojoRepository | ProviderRepository | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap((request) =>
      setModelAndEffort({
        dojoId: request.dojoId,
        model: request.model,
        effort: Option.fromNullOr(request.effort),
      }),
    ),
    Effect.map(({ model, effort }) => ({
      status: 200,
      body: { model, effort: Option.getOrNull(effort) } satisfies Api.ModelAndEffortDto,
    })),
    Effect.catchTags({
      SchemaError: () => invalidRequest,
      UnknownModelException: () => invalidRequest,
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: 'DojoNotFound' } satisfies Api.DojoNotFoundErrorDto,
        }),
      EffortNotSupportedException: () =>
        Effect.succeed({
          status: 422,
          body: { _tag: 'EffortNotSupported' } satisfies Api.EffortNotSupportedErrorDto,
        }),
      NoConnectionException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'NoConnection' } satisfies Api.NoConnectionErrorDto,
        }),
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('dojo.setModelAndEffort failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const invalidRequest = Effect.succeed({
  status: 400,
  body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
})

const decodeRequest = Schema.decodeUnknownEffect(Api.SetModelAndEffortRequestDto)
