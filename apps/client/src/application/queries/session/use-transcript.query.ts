import type { DojoId, SessionId } from '@dojo/api-schema'
import { skipToken, useQuery } from '@tanstack/react-query'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import type { Transcript } from '@/domain/entities/transcript.entity'
import { SessionRepository } from '@/domain/repositories/session.repository'

/**
 * The Dojo's live conversation, which `useDojoEvents` keeps current between fetches, or with
 * `sessionId`, an earlier session's, which never changes once closed.
 */
export function useTranscript(dojoId: DojoId | null, sessionId?: SessionId) {
  const runtime = useRuntime()
  return useQuery({
    queryKey: ['transcript', dojoId, sessionId ?? 'live'],
    queryFn:
      dojoId === null
        ? skipToken
        : ({ signal }) =>
            runtime.runPromise(
              SessionRepository.use((sessions) => sessions.transcript(dojoId, sessionId)),
              { signal },
            ),
    // A refetch read before the last pushed events must not undo them.
    structuralSharing: (current, fetched) =>
      newest(current as Transcript | undefined, fetched as Transcript),
    staleTime: sessionId === undefined ? 0 : Infinity,
    retry: false,
  })
}

function newest(current: Transcript | undefined, fetched: Transcript): Transcript {
  return current !== undefined && current.seq > fetched.seq ? current : fetched
}
