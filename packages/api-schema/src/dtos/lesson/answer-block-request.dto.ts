import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** What the learner has written so far in a freeform block, replacing what it held. */
export const AnswerBlockRequestDto = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  text: Schema.String,
});
export type AnswerBlockRequestDto = typeof AnswerBlockRequestDto.Type;
