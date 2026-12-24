import type { ConnectionMethod } from "@dojo/api-schema";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ConnectionRepository } from "@/domain/repositories/connection.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useApplyConnection() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["connection", "apply"],
    mutationFn: (method: ConnectionMethod) =>
      runtime.runPromise(ConnectionRepository.use((connections) => connections.apply(method))),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["connection"] }),
  });
}
