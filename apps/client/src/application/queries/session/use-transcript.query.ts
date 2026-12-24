import type { DojoId } from "@dojo/api-schema";
import { useQuery } from "@tanstack/react-query";
import type { Transcript } from "../../../domain/entities/transcript.entity";
import { SessionRepository } from "../../../domain/repositories/session.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** The Dojo's conversation, which `useDojoEvents` keeps current between fetches. */
export function useTranscript(dojoId: DojoId) {
  const runtime = useRuntime();
  return useQuery({
    queryKey: ["transcript", dojoId],
    queryFn: ({ signal }) =>
      runtime.runPromise(
        SessionRepository.use((sessions) => sessions.transcript(dojoId)),
        { signal },
      ),
    // A refetch read before the last pushed events must not undo them.
    structuralSharing: (current, fetched) =>
      newest(current as Transcript | undefined, fetched as Transcript),
    retry: false,
  });
}

function newest(current: Transcript | undefined, fetched: Transcript): Transcript {
  return current !== undefined && current.seq > fetched.seq ? current : fetched;
}
