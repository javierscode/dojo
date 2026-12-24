import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { LessonBlockDto } from "./lesson-block.dto";
import { PrimarySourceDto } from "./primary-source.dto";

/** A published lesson, its blocks in order. */
export const LessonDto = Schema.Struct({
  number: LessonNumber,
  title: Schema.String,
  objective: Schema.String,
  /** Estimated minutes. */
  duration: Schema.Int,
  primarySource: PrimarySourceDto,
  finished: Schema.Boolean,
  blocks: Schema.Array(LessonBlockDto),
});
export type LessonDto = typeof LessonDto.Type;
