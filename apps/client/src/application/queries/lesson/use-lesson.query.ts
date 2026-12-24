import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { LessonRepository } from "@/domain/repositories/lesson.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** A published lesson in full, which `useDojoEvents` reloads when the tutor publishes it again. */
export function useLesson(dojoId: DojoId | null, number: LessonNumber | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["lesson", dojoId, number],
    queryFn:
      dojoId === null || number === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              LessonRepository.use((lessons) => lessons.get(dojoId, number)),
              { signal },
            ),
    retry: false,
  });
}
