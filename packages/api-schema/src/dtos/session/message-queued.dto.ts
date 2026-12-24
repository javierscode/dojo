import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { MessageSender } from "../../value-objects/message-sender.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import { Seq } from "../../value-objects/seq.vo";
import { MessageSegmentDto } from "../shared/message-segment.dto";

/** `lessonFinished` names the lesson an app message reports finished. */
export const MessageQueuedDto = Schema.TaggedStruct("MessageQueued", {
  dojoId: DojoId,
  seq: Seq,
  id: QueuedMessageId,
  segments: Schema.Array(MessageSegmentDto),
  from: MessageSender,
  lessonFinished: Schema.NullOr(LessonNumber),
});
export type MessageQueuedDto = typeof MessageQueuedDto.Type;
