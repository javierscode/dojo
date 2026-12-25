import type * as Api from '@dojo/api-schema'
import { Effect } from 'effect'

import { checkClaudeCodeLogin } from '@/application/use-cases/connection/check-claude-code-login.use-case'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'

export const checkClaudeCodeLoginController = (
  _input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, ProviderRepository> =>
  checkClaudeCodeLogin().pipe(
    Effect.map((found) => ({
      status: 200,
      body: { found } satisfies Api.ClaudeCodeLoginDto,
    })),
    Effect.catchTags({
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('connection.checkClaudeCodeLogin failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )
