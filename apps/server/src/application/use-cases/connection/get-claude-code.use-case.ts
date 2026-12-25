import { Effect } from 'effect'

import { ProviderRepository } from '@/domain/repositories/provider.repository'

export const getClaudeCode = Effect.fn('getClaudeCode')(function* () {
  const provider = yield* ProviderRepository
  return yield* provider.claudeCode
})
