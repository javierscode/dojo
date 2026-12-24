import type { DojoId } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** The Dojo's resources, which `useDojoEvents` reloads each time the tutor writes them. */
export function useResources(dojoId: DojoId | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["resources", dojoId],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              FilesRepository.use((files) => files.resources(dojoId)),
              { signal },
            ),
    retry: false,
  });
}
