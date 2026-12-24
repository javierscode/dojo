import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "@/domain/entities/lesson.entity";
import {
  LessonRepository,
  type SaveBlockAnswerInput,
} from "@/domain/repositories/lesson.repository";
import { useRuntime } from "@/application/contexts/app/runtime.context";
import {
  unsentAnswerKey,
  useUnsentBlockAnswers,
} from "@/application/contexts/lesson/unsent-answers.context";

/** Saves the answer a custom block recorded and writes it into the lesson. */
export function useSaveBlockAnswer() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  const unsent = useUnsentBlockAnswers((unsent) => unsent);
  return useMutation({
    mutationFn: (input: SaveBlockAnswerInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.saveBlockAnswer(input))),
    // useAnswerBlock's scope: saves land in order, and a finish waits for them.
    scope: { id: "lesson-answers" },
    onMutate: (input) => {
      unsent.set(unsentAnswerKey(input), input);
    },
    onSuccess: (_result, input) => {
      const key = unsentAnswerKey(input);
      if (unsent.get(key) === input) unsent.delete(key);
      queryClient.setQueryData<Lesson>(["lesson", input.dojoId, input.number], (lesson) =>
        withBlockAnswers(lesson, [input]),
      );
    },
    // Main refused the answer, so the lesson on screen is behind what main holds.
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}

/** The lesson with these answers saved into their custom blocks. */
export function withBlockAnswers(
  lesson: Lesson | undefined,
  answers: ReadonlyArray<SaveBlockAnswerInput>,
): Lesson | undefined {
  if (lesson === undefined || answers.length === 0) return lesson;
  return {
    ...lesson,
    blocks: lesson.blocks.map((block) => {
      if (block._tag !== "Custom") return block;
      const answer = answers.find(({ blockId }) => blockId === block.id);
      return answer === undefined ? block : { ...block, value: answer.value };
    }),
  };
}
