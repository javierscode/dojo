import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Effect from "effect/Effect";
import type { Lesson } from "@/domain/entities/lesson.entity";
import {
  LessonRepository,
  type RevealSolutionInput,
} from "@/domain/repositories/lesson.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";
import {
  unsentAnswerKey,
  useUnsentAnswers,
} from "@/application/contexts/lesson/unsent-answers.context";
import { withAnswers } from "./use-answer-block.mutation";

/** Reveals a freeform block's solution and writes it into the lesson, freezing the answer. */
export function useRevealSolution() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  const unsent = useUnsentAnswers((unsent) => unsent);
  return useMutation({
    // A save that failed just before is sent again first, or main would freeze the older text.
    mutationFn: (input: RevealSolutionInput) => {
      const answer = unsent.get(unsentAnswerKey(input));
      return runtime.runPromise(
        LessonRepository.use((lessons) =>
          Effect.gen(function* () {
            if (answer !== undefined) yield* lessons.answerBlock(answer);
            const solution = yield* lessons.revealSolution(input);
            return { solution, answers: answer === undefined ? [] : [answer] };
          }),
        ),
      );
    },
    // useAnswerBlock's scope: the reveal waits for the save made just before it.
    scope: { id: "lesson-answers" },
    onSuccess: ({ solution, answers }, input) => {
      unsent.delete(unsentAnswerKey(input));
      queryClient.setQueryData<Lesson>(["lesson", input.dojoId, input.number], (lesson) => {
        const answered = withAnswers(lesson, answers);
        return answered === undefined
          ? answered
          : {
              ...answered,
              blocks: answered.blocks.map((block) =>
                block._tag === "Freeform" && block.id === input.blockId
                  ? { ...block, solution }
                  : block,
              ),
            };
      });
    },
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
