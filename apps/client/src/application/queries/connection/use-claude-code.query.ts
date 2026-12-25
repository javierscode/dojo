import { useQuery } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'

/** The Claude Code on this Mac. Any call that fails for want of it looks for it again. */
export function useClaudeCode() {
  const runtime = useRuntime()
  return useQuery({
    queryKey: ['claude-code'],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.claudeCode),
        { signal },
      ),
    retry: false,
  })
}
