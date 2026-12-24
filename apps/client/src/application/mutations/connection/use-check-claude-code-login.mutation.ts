import { useMutation } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'

export function useCheckClaudeCodeLogin() {
  const runtime = useRuntime()
  return useMutation({
    mutationKey: ['connection', 'check-claude-code-login'],
    mutationFn: () =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.checkClaudeCodeLogin),
      ),
  })
}
