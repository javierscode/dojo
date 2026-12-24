import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

export const GetLessonRequestDto = Schema.Struct({ dojoId: DojoId, number: LessonNumber });
export type GetLessonRequestDto = typeof GetLessonRequestDto.Type;
