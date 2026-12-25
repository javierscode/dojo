import { Effect } from 'effect'

import { ProviderRepository } from '@/domain/repositories/provider.repository'

export const checkClaudeCodeLogin = Effect.fn('checkClaudeCodeLogin')(function* () {
  const provider = yield* ProviderRepository
  yield* (yield* provider.claudeCode).requireReady()
  const check = yield* provider.checkConnection({ method: 'claude-code' })
  return check === 'passed'
})
