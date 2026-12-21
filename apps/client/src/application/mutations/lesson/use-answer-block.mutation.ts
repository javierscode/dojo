import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  type AnswerBlockInput,
  LessonRepository,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Saves what the learner has written in a freeform block and writes it into the lesson. */
export function useAnswerBlock() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AnswerBlockInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.answerBlock(input))),
    // Saves and reveals run one at a time, in order, so an older save never lands over a newer
    // one and a reveal waits for the save made just before it.
    scope: { id: "freeform-answers" },
    onSuccess: (_result, { dojoId, number, blockId, text }) =>
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined
          ? lesson
          : {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === "Freeform" && block.id === blockId
                  ? { ...block, answer: text }
                  : block,
              ),
            },
      ),
    // Main refused the answer, so the lesson on screen is behind what main holds.
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
