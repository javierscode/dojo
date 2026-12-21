import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  LessonRepository,
  type SaveBlockAnswerInput,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Saves the answer a custom block recorded and writes it into the lesson. */
export function useSaveBlockAnswer() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveBlockAnswerInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.saveBlockAnswer(input))),
    // useAnswerBlock's scope: saves land in order, and a finish waits for them.
    scope: { id: "lesson-answers" },
    onSuccess: (_result, { dojoId, number, blockId, value }) =>
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined
          ? lesson
          : {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === "Custom" && block.id === blockId ? { ...block, value } : block,
              ),
            },
      ),
    // Main refused the answer, so the lesson on screen is behind what main holds.
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
