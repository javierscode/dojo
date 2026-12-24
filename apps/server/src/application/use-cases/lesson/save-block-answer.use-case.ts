import type { BlockValue, DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { findCustom } from "./get-lesson.use-case";

export type SaveBlockAnswerRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
  readonly value: BlockValue;
};

/** Saves the answer a `custom` block marked `answer` recorded. */
export const saveBlockAnswer = Effect.fn("saveBlockAnswer")(function* (
  request: SaveBlockAnswerRequest,
) {
  const block = yield* findCustom(request);
  const updated = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) =>
      Effect.map(progress.saveBlockAnswer(block, request.value), (saved) => ({
        progress: saved,
        result: undefined,
      })),
  );
  if (Option.isNone(updated)) return yield* new LessonNotFoundException();
});
