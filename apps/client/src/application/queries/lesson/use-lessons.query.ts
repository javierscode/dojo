import type { DojoId } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { LessonRepository } from "@/domain/repositories/lesson.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** The Dojo's lessons, the one being agreed included, which `useDojoEvents` reloads. */
export function useLessons(dojoId: DojoId | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["lessons", dojoId],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              LessonRepository.use((lessons) => lessons.list(dojoId)),
              { signal },
            ),
    retry: false,
  });
}
