import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { MessageSegmentDto } from "../shared/message-segment.dto";

export const SendMessageRequestDto = Schema.Struct({
  dojoId: DojoId,
  segments: Schema.Array(MessageSegmentDto),
});
export type SendMessageRequestDto = typeof SendMessageRequestDto.Type;
