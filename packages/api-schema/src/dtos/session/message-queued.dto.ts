import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import { Seq } from "../../value-objects/seq.vo";

export const MessageQueuedDto = Schema.TaggedStruct("MessageQueued", {
  dojoId: DojoId,
  seq: Seq,
  id: QueuedMessageId,
  text: Schema.String,
});
export type MessageQueuedDto = typeof MessageQueuedDto.Type;
