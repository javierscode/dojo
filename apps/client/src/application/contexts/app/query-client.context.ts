import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

/** The app's query client. Tests build theirs here too, so they run with the same defaults. */
export function createQueryClient(): QueryClient {
  // Claude Code can go while Dojo is open, and any call may fail for want of it.
  const lookForClaudeCode = () => void queryClient.invalidateQueries({ queryKey: ['claude-code'] })
  // Every call goes to main over local IPC, so none waits for the browser to report a network.
  const queryClient = new QueryClient({
    queryCache: new QueryCache({
      onError: (_error, query) => {
        // Looking again on its own failure would never stop.
        if (query.queryKey[0] !== 'claude-code') lookForClaudeCode()
      },
    }),
    mutationCache: new MutationCache({ onError: lookForClaudeCode }),
    defaultOptions: {
      queries: { networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  })
  return queryClient
}
