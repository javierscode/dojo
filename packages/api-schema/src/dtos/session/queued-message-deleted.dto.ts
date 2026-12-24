import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";
import { Seq } from "../../value-objects/seq.vo";

export const QueuedMessageDeletedDto = Schema.TaggedStruct("QueuedMessageDeleted", {
  dojoId: DojoId,
  seq: Seq,
  id: QueuedMessageId,
});
export type QueuedMessageDeletedDto = typeof QueuedMessageDeletedDto.Type;
