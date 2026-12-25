import { type DefaultError, MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'

/** The app's query client. Tests build theirs here too, so they run with the same defaults. */
export function createQueryClient(): QueryClient {
  // Claude Code can go while Dojo is open, and the call that finds out may be any of them.
  const onError = (error: DefaultError) => {
    if (error._tag === 'ClaudeCodeUnavailableException')
      void queryClient.invalidateQueries({ queryKey: ['claude-code'] })
  }
  // Every call goes to main over local IPC, so none waits for the browser to report a network.
  const queryClient = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: { networkMode: 'always' },
      mutations: { networkMode: 'always' },
    },
  })
  return queryClient
}
