import type * as Api from '@dojo/api-schema'
import { Effect } from 'effect'

import { listModels } from '@/application/use-cases/connection/list-models.use-case'
import type { ConnectionRepository } from '@/domain/repositories/connection.repository'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'

export const listModelsController = (
  _input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  ConnectionRepository | ProviderRepository
> =>
  listModels().pipe(
    Effect.map((models) => ({
      status: 200,
      body: models.map(({ id, name, description, efforts }): Api.ModelDto => ({
        id,
        name,
        description,
        efforts,
      })),
    })),
    Effect.catchTags({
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
        Effect.logError('connection.listModels failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )
