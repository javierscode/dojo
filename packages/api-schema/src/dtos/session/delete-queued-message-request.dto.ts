import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";

export const DeleteQueuedMessageRequestDto = Schema.Struct({ dojoId: DojoId, id: QueuedMessageId });
export type DeleteQueuedMessageRequestDto = typeof DeleteQueuedMessageRequestDto.Type;
