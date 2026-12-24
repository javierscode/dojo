import { useMutation } from "@tanstack/react-query";
import { ExternalLinkRepository } from "@/domain/repositories/external-link.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";

/** Opens a web link in the system browser, so the app's window stays where it is. */
export function useOpenExternalLink() {
  const runtime = useRuntime();
  return useMutation({
    mutationFn: (url: string) =>
      runtime.runPromise(ExternalLinkRepository.use((links) => links.open(url))),
  });
}
