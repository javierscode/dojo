import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** A pick of the quiz's `option`, numbered from 0. */
export const AnswerQuizRequestDto = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  option: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type AnswerQuizRequestDto = typeof AnswerQuizRequestDto.Type;
