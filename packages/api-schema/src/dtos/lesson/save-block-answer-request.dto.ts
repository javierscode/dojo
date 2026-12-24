import * as Schema from "effect/Schema";
import { BlockValue } from "../../value-objects/block-value.vo";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** The answer a `custom` block marked `answer` records, replacing what it held; null clears it. */
export const SaveBlockAnswerRequestDto = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  value: BlockValue,
});
export type SaveBlockAnswerRequestDto = typeof SaveBlockAnswerRequestDto.Type;
