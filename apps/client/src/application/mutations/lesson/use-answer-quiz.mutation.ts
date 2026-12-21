import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  type AnswerQuizInput,
  LessonRepository,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Picks a quiz option and writes main's correction into the lesson. */
export function useAnswerQuiz() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AnswerQuizInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.answerQuiz(input))),
    onSuccess: (result, { dojoId, number, blockId, option }) =>
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined
          ? lesson
          : {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === "Quiz" && block.id === blockId
                  ? { ...block, picks: [...block.picks, option], reveal: result.reveal }
                  : block,
              ),
            },
      ),
    // Main refused the pick, so the lesson on screen is behind what main holds.
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
