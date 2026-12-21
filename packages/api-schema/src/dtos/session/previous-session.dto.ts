import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { SessionId } from "../../value-objects/session-id.vo";

/**
 * The session before the live one, which the live chat folds into one row: the lesson it came
 * from, and how many of its messages are the learner's or the tutor's.
 */
export const PreviousSessionDto = Schema.Struct({
  sessionId: SessionId,
  lesson: LessonNumber,
  messages: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
});
export type PreviousSessionDto = typeof PreviousSessionDto.Type;
