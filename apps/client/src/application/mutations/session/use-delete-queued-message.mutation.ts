import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type DeleteQueuedMessageInput,
  SessionRepository,
} from "@/domain/repositories/session.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useDeleteQueuedMessage() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: DeleteQueuedMessageInput) =>
      runtime.runPromise(SessionRepository.use((sessions) => sessions.deleteQueued(input))),
    onSuccess: (_result, input) =>
      queryClient.invalidateQueries({ queryKey: ["transcript", input.dojoId, "live"] }),
  });
}
