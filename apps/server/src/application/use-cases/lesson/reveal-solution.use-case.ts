import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { findFreeform } from "./get-lesson.use-case";

export type RevealSolutionRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
};

/** Gives a freeform block's solution and freezes the learner's answer. */
export const revealSolution = Effect.fn("revealSolution")(function* (
  request: RevealSolutionRequest,
) {
  const block = yield* findFreeform(request);
  const updated = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) =>
      Effect.map(progress.revealSolution(block.id), (revealed) => ({
        progress: revealed,
        result: block.shownSolution(),
      })),
  );
  if (Option.isNone(updated)) return yield* new LessonNotFoundException();
  return updated.value;
});
