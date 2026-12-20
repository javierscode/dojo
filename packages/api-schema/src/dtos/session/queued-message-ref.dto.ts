import * as Schema from "effect/Schema";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";

export const QueuedMessageRefDto = Schema.Struct({ id: QueuedMessageId });
export type QueuedMessageRefDto = typeof QueuedMessageRefDto.Type;
