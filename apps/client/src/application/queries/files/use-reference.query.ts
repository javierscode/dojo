import type { DojoId, ReferenceSlug } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import { FilesRepository } from "@/domain/repositories/files.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/**
 * One of the Dojo's references. Its key sits under `useReferences`' key, so `useDojoEvents`
 * reloads it whenever the tutor writes a reference.
 */
export function useReference(dojoId: DojoId | null, slug: ReferenceSlug | null) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["references", dojoId, slug],
    queryFn:
      dojoId === null || slug === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              FilesRepository.use((files) => files.reference(dojoId, slug)),
              { signal },
            ),
    retry: false,
  });
}
