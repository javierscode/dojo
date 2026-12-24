import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  LessonRepository,
  type StartNextLessonInput,
} from "@/domain/repositories/lesson.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/**
 * Starts the lesson after the reviewed one: main opens a new session for it. It resolves once the
 * lesson list holds the new lesson, so its page opens on it.
 */
export function useStartNextLesson() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: StartNextLessonInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.startNext(input))),
    // The Dojo is planning again, and the reviewed lesson now has its whole session behind it.
    // The live chat holds the old session with the new one's first events after it. A refetch
    // could lose to that copy by seq, so it starts empty: events pushed meanwhile wait for it.
    onSuccess: (_number, { dojoId }) =>
      Promise.all([
        queryClient.resetQueries({ queryKey: ["transcript", dojoId, "live"] }),
        queryClient.invalidateQueries({ queryKey: ["lessons", dojoId] }),
        queryClient.invalidateQueries({ queryKey: ["dojos"] }),
        queryClient.invalidateQueries({ queryKey: ["lesson", dojoId] }),
      ]),
  });
}
