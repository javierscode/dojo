import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { SessionId } from "../../value-objects/session-id.vo";

/** The session before the live one, which the live chat folds into one row, and its lesson. */
export const PreviousSessionDto = Schema.Struct({
  sessionId: SessionId,
  lesson: LessonNumber,
});
export type PreviousSessionDto = typeof PreviousSessionDto.Type;
