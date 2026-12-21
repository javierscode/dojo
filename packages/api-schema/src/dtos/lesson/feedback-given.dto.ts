import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/**
 * The tutor gave its feedback on lesson `number`, or gave it again, so the lesson and the Dojo's
 * phase are read again. It comes from a tool call, outside the transcript, so it carries no seq.
 */
export const FeedbackGivenDto = Schema.TaggedStruct("FeedbackGiven", {
  dojoId: DojoId,
  number: LessonNumber,
});
export type FeedbackGivenDto = typeof FeedbackGivenDto.Type;
