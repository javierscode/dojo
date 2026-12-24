import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** Reveals a freeform block's solution, which freezes its answer. */
export const RevealSolutionRequestDto = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
});
export type RevealSolutionRequestDto = typeof RevealSolutionRequestDto.Type;
