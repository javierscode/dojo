import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";

/** One of the Dojo's lessons as its list shows it; a proposed one is still being agreed. */
export const LessonSummaryDto = Schema.Struct({
  number: LessonNumber,
  status: Schema.Literal("proposed"),
  title: Schema.String,
  objective: Schema.String,
  /** Estimated minutes. */
  duration: Schema.Int,
  /** What the warm-up covers; null for a first lesson. */
  warmup: Schema.NullOr(Schema.String),
});
export type LessonSummaryDto = typeof LessonSummaryDto.Type;
