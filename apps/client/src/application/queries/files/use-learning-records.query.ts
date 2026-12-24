import type { DojoId } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** The Dojo's learning records, newest first, which `useDojoEvents` reloads as the tutor writes. */
export function useLearningRecords(dojoId: DojoId | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["learning-records", dojoId],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              FilesRepository.use((files) => files.learningRecords(dojoId)),
              { signal },
            ),
    retry: false,
  });
}
