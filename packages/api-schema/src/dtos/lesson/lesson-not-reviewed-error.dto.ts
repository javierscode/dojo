import * as Schema from "effect/Schema";

/** The live session's lesson has no feedback yet, so the next one cannot start. */
export const LessonNotReviewedErrorDto = Schema.TaggedStruct("LessonNotReviewed", {});
export type LessonNotReviewedErrorDto = typeof LessonNotReviewedErrorDto.Type;
