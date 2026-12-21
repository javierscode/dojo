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
  useUnsentAnswers,
} from "../../contexts/lesson/unsent-answers.context";
import { withAnswers } from "./use-answer-block.mutation";

/** Finishes the lesson: main freezes its answers and sends them to the tutor. */
export function useFinishLesson() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  const unsent = useUnsentAnswers((unsent) => unsent);
  return useMutation({
    // Saves that failed are sent again first, or main would freeze the older text; one still
    // failing fails the finish, which the learner can try again.
    mutationFn: (input: FinishLessonInput) => {
      const lesson = queryClient.getQueryData<Lesson>(["lesson", input.dojoId, input.number]);
      const answers = unsentAnswersOf(unsent, lesson, input);
      return runtime.runPromise(
        LessonRepository.use((lessons) =>
          Effect.forEach(answers, (answer) => lessons.answerBlock(answer), { discard: true }).pipe(
            Effect.andThen(lessons.finish(input)),
            Effect.as(answers),
          ),
        ),
      );
    },
    // useAnswerBlock's and useSaveBlockAnswer's scope: the finish waits for every save made before
    // it, so none is refused.
    scope: { id: "lesson-answers" },
    onSuccess: (answers, { dojoId, number }) => {
      for (const answer of answers) unsent.delete(unsentAnswerKey(answer));
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) => {
        const answered = withAnswers(lesson, answers);
        return answered === undefined ? answered : { ...answered, finished: true };
      });
      // The Dojo is reviewing now.
      return queryClient.invalidateQueries({ queryKey: ["dojos"] });
    },
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
