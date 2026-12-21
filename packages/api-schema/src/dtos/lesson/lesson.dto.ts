import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { SessionId } from "../../value-objects/session-id.vo";
import { Verdict } from "../../value-objects/verdict.vo";
import { LessonBlockDto } from "./lesson-block.dto";
import { PrimarySourceDto } from "./primary-source.dto";

/**
 * A published lesson, its blocks in order; `feedback` is the tutor's, by block id, once given.
 * `sessionId` is the session that published it, and `closed` says it is no longer the Dojo's live
 * one. Only a closed lesson carries `summary`, the tutor's last message after its feedback, and
 * `addedRecords`, the numbers of the learning records that name this lesson.
 */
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
  /** ISO instant. */
  finishedAt: Schema.NullOr(Schema.String),
  sessionId: SessionId,
  closed: Schema.Boolean,
  summary: Schema.NullOr(Schema.String),
  addedRecords: Schema.Array(Schema.Int),
});
export type LessonDto = typeof LessonDto.Type;
