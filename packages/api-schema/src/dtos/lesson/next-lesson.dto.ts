import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** The lesson the new session agrees with the learner. */
export const NextLessonDto = Schema.Struct({ number: LessonNumber });
export type NextLessonDto = typeof NextLessonDto.Type;
