import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { findFreeform } from "./get-lesson.use-case";

export type AnswerBlockRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
  readonly text: string;
};

/** Saves what the learner has written so far in a freeform block. */
export const answerBlock = Effect.fn("answerBlock")(function* (request: AnswerBlockRequest) {
  const block = yield* findFreeform(request);
  const updated = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) =>
      Effect.map(progress.answer(block.id, request.text), (answered) => ({
        progress: answered,
        result: undefined,
      })),
  );
  if (Option.isNone(updated)) return yield* new LessonNotFoundException();
});
