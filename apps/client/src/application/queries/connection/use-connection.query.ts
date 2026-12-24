import { useQuery } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'

export function useConnection() {
  const runtime = useRuntime()
  return useQuery({
    queryKey: ['connection'],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.get),
        { signal },
      ),
    retry: false,
  })
}
