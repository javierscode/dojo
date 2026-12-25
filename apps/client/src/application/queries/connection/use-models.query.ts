import { useQuery } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'

import { useClaudeCode } from './use-claude-code.query'
import { useConnection } from './use-connection.query'

/** The models the connection in use offers; waits for one in use and a Claude Code that lists them. */
export function useModels() {
  const runtime = useRuntime()
  const { data: connection } = useConnection()
  const inUse = connection?.inUse ?? null
  const { data: claudeCode } = useClaudeCode()
  return useQuery({
    queryKey: ['models', inUse],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.listModels),
        { signal },
      ),
    enabled: inUse !== null && claudeCode?.ready !== false,
    // The Claude CLI main runs updates itself while Dojo is open, and may bring new models.
    staleTime: 5 * 60_000,
    // Main starts a Claude CLI to list them, which can fail where a second start succeeds, and
    // the adapter retries only the transport. Without Claude Code no start succeeds.
    retry: (failures, error) => failures < 1 && error._tag !== 'ClaudeCodeUnavailableException',
  })
}
