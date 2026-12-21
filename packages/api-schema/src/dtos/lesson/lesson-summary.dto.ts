import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/**
 * One of the Dojo's lessons as its list shows it: one a later session agrees before its tutor
 * proposed anything, one proposed and still being agreed, or one published that can be studied.
 */
export const LessonSummaryDto = Schema.Union([
  Schema.Struct({ number: LessonNumber, status: Schema.Literal("agreeing") }),
  Schema.Struct({
    number: LessonNumber,
    status: Schema.Literals(["proposed", "published"]),
    title: Schema.String,
    objective: Schema.String,
    /** Estimated minutes. */
    duration: Schema.Int,
    /** What the warm-up covers, while it is proposed; null for a first lesson. */
    warmup: Schema.NullOr(Schema.String),
  }),
]);
export type LessonSummaryDto = typeof LessonSummaryDto.Type;
