import * as Api from '@dojo/api-schema'
import { Effect, Option, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { createDojo } from '@/application/use-cases/dojo/create-dojo.use-case'
import type { ConnectionRepository } from '@/domain/repositories/connection.repository'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'

import { toDojoDto } from './list-dojos.controller'

export const createDojoController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  ConnectionRepository | DojoRepository | ProviderRepository | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap((request) =>
      createDojo({
        topic: request.topic,
        model: Option.fromNullishOr(request.model),
        effort: Option.fromNullishOr(request.effort),
      }),
    ),
    Effect.map((listed) => ({ status: 201, body: toDojoDto(listed) })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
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
        Effect.logError('dojo.create failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const decodeRequest = Schema.decodeUnknownEffect(Api.CreateDojoRequestDto)
