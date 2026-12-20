import * as Schema from "effect/Schema";
import { QueuedMessageRefDto } from "./queued-message-ref.dto";

/** `session.send`'s 202: the tutor is working, so the message waits for its turn to end. */
export const SendMessageQueuedResponseDto = Schema.Struct({ queued: QueuedMessageRefDto });
export type SendMessageQueuedResponseDto = typeof SendMessageQueuedResponseDto.Type;
