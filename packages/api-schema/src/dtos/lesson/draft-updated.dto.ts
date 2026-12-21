import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { LessonBlockDto } from "./lesson-block.dto";

/**
 * The tutor is writing lesson `number`: its title and the blocks whose fence closed so far, with
 * the answers left out as in a published lesson. It comes from the streamed `Write`, outside the
 * transcript, so it carries no seq.
 */
export const DraftUpdatedDto = Schema.TaggedStruct("DraftUpdated", {
  dojoId: DojoId,
  number: LessonNumber,
  title: Schema.String,
  blocks: Schema.Array(LessonBlockDto),
});
export type DraftUpdatedDto = typeof DraftUpdatedDto.Type;
