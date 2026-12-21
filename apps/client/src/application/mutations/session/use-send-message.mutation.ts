import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type SendMessageInput,
  SessionRepository,
} from "../../../domain/repositories/session.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

export function useSendMessage() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SendMessageInput) =>
      runtime.runPromise(SessionRepository.use((sessions) => sessions.send(input))),
    onSuccess: (_seq, input) =>
      queryClient.invalidateQueries({ queryKey: ["transcript", input.dojoId, "live"] }),
  });
}
