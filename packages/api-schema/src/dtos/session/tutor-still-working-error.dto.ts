import * as Schema from "effect/Schema";

/** The tutor's turn is still going, so the session cannot change yet. */
export const TutorStillWorkingErrorDto = Schema.TaggedStruct("TutorStillWorking", {});
export type TutorStillWorkingErrorDto = typeof TutorStillWorkingErrorDto.Type;
