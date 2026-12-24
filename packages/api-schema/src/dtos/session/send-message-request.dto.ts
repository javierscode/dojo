import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { MessageText } from "../../value-objects/message-text.vo";

export const SendMessageRequestDto = Schema.Struct({ dojoId: DojoId, text: MessageText });
export type SendMessageRequestDto = typeof SendMessageRequestDto.Type;
