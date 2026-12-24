import { useMutation } from "@tanstack/react-query";
import { ConnectionRepository } from "@/domain/repositories/connection.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

export function useCheckClaudeCodeLogin() {
  const runtime = useRuntime();
  return useMutation({
    mutationKey: ["connection", "check-claude-code-login"],
    mutationFn: () =>
      runtime.runPromise(
        ConnectionRepository.use((connections) => connections.checkClaudeCodeLogin),
      ),
  });
}
