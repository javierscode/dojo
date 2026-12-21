import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** Finishes the lesson: its answers freeze and go to the tutor. */
export const FinishLessonRequestDto = Schema.Struct({ dojoId: DojoId, number: LessonNumber });
export type FinishLessonRequestDto = typeof FinishLessonRequestDto.Type;
