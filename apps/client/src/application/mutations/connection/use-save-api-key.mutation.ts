import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ConnectionRepository,
  type SaveApiKeyInput,
} from "@/domain/repositories/connection.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useSaveApiKey() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["connection", "save-api-key"],
    mutationFn: (input: SaveApiKeyInput) =>
      runtime.runPromise(ConnectionRepository.use((connections) => connections.saveApiKey(input))),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["connection"] }),
  });
}
