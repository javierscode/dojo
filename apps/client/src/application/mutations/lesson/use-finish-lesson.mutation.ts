import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  type FinishLessonInput,
  LessonRepository,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";

/** Finishes the lesson: main freezes its answers and sends them to the tutor. */
export function useFinishLesson() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: FinishLessonInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.finish(input))),
    // useAnswerBlock's scope: the finish waits for every save made before it, so none is refused.
    scope: { id: "freeform-answers" },
    onSuccess: (_result, { dojoId, number }) => {
      queryClient.setQueryData<Lesson>(["lesson", dojoId, number], (lesson) =>
        lesson === undefined ? lesson : { ...lesson, finished: true },
      );
      // The Dojo is reviewing now.
      return queryClient.invalidateQueries({ queryKey: ["dojos"] });
    },
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}
