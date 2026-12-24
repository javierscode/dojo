import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { MessageSender } from "../../value-objects/message-sender.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import { MessageSegmentDto } from "../shared/message-segment.dto";

/**
 * A message sent during the tutor's turn, waiting for that turn to end; the learner can delete
 * their own. `lessonFinished` names the lesson an app message reports finished.
 */
export const QueuedMessageDto = Schema.Struct({
  id: QueuedMessageId,
  segments: Schema.Array(MessageSegmentDto),
  from: MessageSender,
  lessonFinished: Schema.NullOr(LessonNumber),
});
export type QueuedMessageDto = typeof QueuedMessageDto.Type;
