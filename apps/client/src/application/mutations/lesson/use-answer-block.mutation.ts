import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import {
  type AnswerBlockInput,
  LessonRepository,
} from "../../../domain/repositories/lesson.repository";
import { useRuntime } from "../../contexts/app/runtime.context";
import { unsentAnswerKey, useUnsentAnswers } from "../../contexts/lesson/unsent-answers.context";

/** Saves what the learner has written in a freeform block and writes it into the lesson. */
export function useAnswerBlock() {
  const runtime = useRuntime();
  const queryClient = useQueryClient();
  const unsent = useUnsentAnswers((unsent) => unsent);
  return useMutation({
    mutationFn: (input: AnswerBlockInput) =>
      runtime.runPromise(LessonRepository.use((lessons) => lessons.answerBlock(input))),
    // Saves and reveals run one at a time, in order, so an older save never lands over a newer
    // one and a reveal waits for the save made just before it.
    scope: { id: "freeform-answers" },
    onMutate: (input) => {
      unsent.set(unsentAnswerKey(input), input);
    },
    onSuccess: (_result, input) => {
      const key = unsentAnswerKey(input);
      if (unsent.get(key)?.text === input.text) unsent.delete(key);
      queryClient.setQueryData<Lesson>(["lesson", input.dojoId, input.number], (lesson) =>
        withAnswers(lesson, [input]),
      );
    },
    // Main refused the answer, so the lesson on screen is behind what main holds.
    onError: (_error, { dojoId, number }) =>
      queryClient.invalidateQueries({ queryKey: ["lesson", dojoId, number] }),
  });
}

/** The lesson with these answers saved into their freeform blocks. */
export function withAnswers(
  lesson: Lesson | undefined,
  answers: ReadonlyArray<AnswerBlockInput>,
): Lesson | undefined {
  if (lesson === undefined || answers.length === 0) return lesson;
  return {
    ...lesson,
    blocks: lesson.blocks.map((block) => {
      if (block._tag !== "Freeform") return block;
      const answer = answers.find(({ blockId }) => blockId === block.id);
      return answer === undefined ? block : { ...block, answer: answer.text };
    }),
  };
}
