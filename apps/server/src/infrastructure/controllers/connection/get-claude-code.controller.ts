import type * as Api from '@dojo/api-schema'
import { Effect, Option } from 'effect'

import { getClaudeCode } from '@/application/use-cases/connection/get-claude-code.use-case'
import type { ProviderRepository } from '@/domain/repositories/provider.repository'

export const getClaudeCodeController = (
  _input: unknown,
): Effect.Effect<{ status: number; body: unknown }, never, ProviderRepository> =>
  getClaudeCode().pipe(
    Effect.map(({ status, installed, required }) => ({
      status: 200,
      body: {
        status,
        installed: Option.getOrNull(installed),
        required,
      } satisfies Api.ClaudeCodeDto,
    })),
  )
