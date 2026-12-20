import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

export const LearnerMessageDto = Schema.TaggedStruct("LearnerMessage", {
  dojoId: DojoId,
  seq: Seq,
  text: Schema.String,
});
export type LearnerMessageDto = typeof LearnerMessageDto.Type;
