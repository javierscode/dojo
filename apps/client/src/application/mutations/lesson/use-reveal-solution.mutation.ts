import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  LessonRepository,
  type RevealSolutionInput,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Reveals a freeform block's solution and writes it into the lesson, freezing the answer. */
export function useRevealSolution() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RevealSolutionInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.revealSolution(input))),
    // useAnswerBlock's scope: the reveal waits for the save made just before it.
    scope: { id: "freeform-answers" },
    onSuccess: (solution, { dojoId, number, blockId }) =>
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined
          ? lesson
          : {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === "Freeform" && block.id === blockId ? { ...block, solution } : block,
              ),
            },
      ),
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
