import * as Schema from "effect/Schema";

/** No published lesson has that number in the Dojo. */
export const LessonNotFoundErrorDto = Schema.TaggedStruct("LessonNotFound", {});
export type LessonNotFoundErrorDto = typeof LessonNotFoundErrorDto.Type;
