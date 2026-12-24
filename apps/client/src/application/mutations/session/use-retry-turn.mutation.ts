import type { DojoId } from "@dojo/api-schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { SessionRepository } from "@/domain/repositories/session.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useRetryTurn() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (dojoId: DojoId) =>
      runtime.runPromise(SessionRepository.use((sessions) => sessions.retry(dojoId))),
    onSuccess: (_result, dojoId) =>
      queryClient.invalidateQueries({ queryKey: ["transcript", dojoId, "live"] }),
  });
}
