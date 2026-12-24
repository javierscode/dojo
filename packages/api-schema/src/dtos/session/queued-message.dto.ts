import * as Schema from "effect/Schema";
import { QueuedMessageId } from "../../value-objects/queued-message-id.vo";

/** A message the learner sent during the tutor's turn, waiting for that turn to end. */
export const QueuedMessageDto = Schema.Struct({ id: QueuedMessageId, text: Schema.String });
export type QueuedMessageDto = typeof QueuedMessageDto.Type;
