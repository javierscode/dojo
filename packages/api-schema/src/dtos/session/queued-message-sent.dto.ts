import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import { Seq } from "../../value-objects/seq.vo";

/** The queued message went to the tutor, and now reads as one of the learner's messages. */
export const QueuedMessageSentDto = Schema.TaggedStruct("QueuedMessageSent", {
  dojoId: DojoId,
  seq: Seq,
  id: QueuedMessageId,
});
export type QueuedMessageSentDto = typeof QueuedMessageSentDto.Type;
