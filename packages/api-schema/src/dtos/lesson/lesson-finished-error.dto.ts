import * as Schema from "effect/Schema";

/** The learner finished the lesson, so its answers are frozen. */
export const LessonFinishedErrorDto = Schema.TaggedStruct("LessonFinished", {});
export type LessonFinishedErrorDto = typeof LessonFinishedErrorDto.Type;
