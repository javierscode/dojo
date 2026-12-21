import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/**
 * The tutor published lesson `number`, or published it again, so the lessons and the Dojo's phase
 * are read again. It comes from a tool call, outside the transcript, so it carries no seq.
 */
export const LessonPublishedDto = Schema.TaggedStruct("LessonPublished", {
  dojoId: DojoId,
  number: LessonNumber,
});
export type LessonPublishedDto = typeof LessonPublishedDto.Type;
