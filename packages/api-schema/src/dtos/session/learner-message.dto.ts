import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";
import { MessageSegmentDto } from "../shared/message-segment.dto";

export const LearnerMessageDto = Schema.TaggedStruct("LearnerMessage", {
  dojoId: DojoId,
  seq: Seq,
  segments: Schema.Array(MessageSegmentDto),
});
export type LearnerMessageDto = typeof LearnerMessageDto.Type;
