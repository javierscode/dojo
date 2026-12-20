import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

export const TutorTextDeltaDto = Schema.TaggedStruct("TutorTextDelta", {
  dojoId: DojoId,
  seq: Seq,
  text: Schema.String,
});
export type TutorTextDeltaDto = typeof TutorTextDeltaDto.Type;
