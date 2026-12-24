import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { skipToken, useQuery } from "@tanstack/react-query";
import type { LessonDraft } from "../../../domain/entities/lesson-draft.entity";

/**
 * The lesson the tutor is writing, null once dropped. Nothing fetches it: `useDojoEvents` writes it
 * from the pushed drafts, and a page opened mid-write sees it from the next block on.
 */
export function useDraft(dojoId: DojoId | null, number: LessonNumber | null) {
  return useQuery<LessonDraft | null>({
    queryKey: ["draft", dojoId, number],
    queryFn: skipToken,
  });
}
