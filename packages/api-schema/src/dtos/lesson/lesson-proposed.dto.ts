import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/**
 * The tutor proposed lesson `number`, or replaced its proposal, so the lessons are read again. It
 * comes from a tool call, outside the transcript, so it carries no seq.
 */
export const LessonProposedDto = Schema.TaggedStruct("LessonProposed", {
  dojoId: DojoId,
  number: LessonNumber,
});
export type LessonProposedDto = typeof LessonProposedDto.Type;
