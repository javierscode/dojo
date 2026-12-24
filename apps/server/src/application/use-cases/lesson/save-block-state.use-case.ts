import type { BlockValue, DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { findCustom } from "./get-lesson.use-case";

export type SaveBlockStateRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
  readonly value: BlockValue;
};

/** Saves a `custom` block's UI state, figure or answer block, finished lesson or not. */
export const saveBlockState = Effect.fn("saveBlockState")(function* (
  request: SaveBlockStateRequest,
) {
  const block = yield* findCustom(request);
  const updated = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) =>
      Effect.succeed({
        progress: progress.saveBlockState(block.id, request.value),
        result: undefined,
      }),
  );
  if (Option.isNone(updated)) return yield* new LessonNotFoundException();
});
