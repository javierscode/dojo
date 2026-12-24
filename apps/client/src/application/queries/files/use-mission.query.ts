import type { DojoId } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** The Dojo's mission, which `useDojoEvents` reloads each time the tutor writes it. */
export function useMission(dojoId: DojoId | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["mission", dojoId],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              FilesRepository.use((files) => files.mission(dojoId)),
              { signal },
            ),
    retry: false,
  });
}
