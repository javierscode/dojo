import * as Schema from "effect/Schema";
import { BlockValue } from "../../value-objects/block-value.vo";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** A `custom` block's UI state, replacing what it held; null clears it. */
export const SaveBlockStateRequestDto = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  value: BlockValue,
});
export type SaveBlockStateRequestDto = typeof SaveBlockStateRequestDto.Type;
