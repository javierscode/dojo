import { useMutation, useQueryClient } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import {
  type DeleteQueuedMessageInput,
  SessionRepository,
} from '@/domain/repositories/session.repository'

export function useDeleteQueuedMessage() {
  const runtime = useRuntime()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: DeleteQueuedMessageInput) =>
      runtime.runPromise(SessionRepository.use((sessions) => sessions.deleteQueued(input))),
    onSuccess: (_result, input) =>
      queryClient.invalidateQueries({ queryKey: ['transcript', input.dojoId, 'live'] }),
  })
}
