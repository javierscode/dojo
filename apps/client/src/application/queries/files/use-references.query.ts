import type { DojoId } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** The Dojo's references, which `useDojoEvents` reloads each time the tutor writes one. */
export function useReferences(dojoId: DojoId | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["references", dojoId],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              FilesRepository.use((files) => files.references(dojoId)),
              { signal },
            ),
    retry: false,
  });
}
