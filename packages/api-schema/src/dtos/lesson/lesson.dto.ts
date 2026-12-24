import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { Verdict } from "../../value-objects/verdict.vo";
import { LessonBlockDto } from "./lesson-block.dto";
import { PrimarySourceDto } from "./primary-source.dto";

/** A published lesson, its blocks in order; `feedback` is the tutor's, by block id, once given. */
export const LessonDto = Schema.Struct({
  number: LessonNumber,
  title: Schema.String,
  objective: Schema.String,
  /** Estimated minutes. */
  duration: Schema.Int,
  primarySource: PrimarySourceDto,
  finished: Schema.Boolean,
  blocks: Schema.Array(LessonBlockDto),
  feedback: Schema.NullOr(
    Schema.Record(Schema.String, Schema.Struct({ verdict: Verdict, comment: Schema.String })),
  ),
});
export type LessonDto = typeof LessonDto.Type;
