import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as Effect from "effect/Effect";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  type FinishLessonInput,
  LessonRepository,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";
import {
  unsentAnswerKey,
  unsentAnswersOf,
  unsentBlockAnswersOf,
  useUnsentAnswers,
  useUnsentBlockAnswers,
} from "../../contexts/lesson/unsent-answers.context";
import { withAnswers } from "./use-answer-block.mutation";
import { withBlockAnswers } from "./use-save-block-answer.mutation";

/** Finishes the lesson: main freezes its answers and sends them to the tutor. */
export function useFinishLesson() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  const unsent = useUnsentAnswers((unsent) => unsent);
  const unsentBlocks = useUnsentBlockAnswers((unsent) => unsent);
  return useMutation({
    // Saves that failed are sent again first, or main would freeze the older text; one still
    // failing fails the finish, which the learner can try again.
    mutationFn: (input: FinishLessonInput) => {
      const lesson = queryClient.getQueryData<Lesson>(["lesson", input.dojoId, input.number]);
      const answers = unsentAnswersOf(unsent, lesson, input);
      const blockAnswers = unsentBlockAnswersOf(unsentBlocks, lesson, input);
      return runtime.runPromise(
        LessonRepository.use((lessons) =>
          Effect.gen(function* () {
            yield* Effect.forEach(answers, lessons.answerBlock, { discard: true });
            yield* Effect.forEach(blockAnswers, lessons.saveBlockAnswer, { discard: true });
            yield* lessons.finish(input);
            return { answers, blockAnswers };
          }),
        ),
      );
    },
    // useAnswerBlock's and useSaveBlockAnswer's scope: the finish waits for every save made before
    // it, so none is refused.
    scope: { id: "lesson-answers" },
    onSuccess: ({ answers, blockAnswers }, { dojoId, number }) => {
      for (const answer of answers) unsent.delete(unsentAnswerKey(answer));
      for (const answer of blockAnswers) unsentBlocks.delete(unsentAnswerKey(answer));
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) => {
        const answered = withBlockAnswers(withAnswers(lesson, answers), blockAnswers);
        return answered === undefined ? answered : { ...answered, finished: true };
      });
      // The Dojo is reviewing now.
      return queryClient.invalidateQueries({ queryKey: ["dojos"] });
    },
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
