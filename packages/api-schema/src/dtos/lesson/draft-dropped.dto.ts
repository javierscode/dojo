import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** The draft of lesson `number` is gone: the tutor's turn ended before its file was written. */
export const DraftDroppedDto = Schema.TaggedStruct("DraftDropped", {
  dojoId: DojoId,
  number: LessonNumber,
});
export type DraftDroppedDto = typeof DraftDroppedDto.Type;
