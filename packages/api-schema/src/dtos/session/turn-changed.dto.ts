import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";
import { Turn } from "../../value-objects/turn.vo";

export const TurnChangedDto = Schema.TaggedStruct("TurnChanged", {
  dojoId: DojoId,
  seq: Seq,
  turn: Turn,
});
export type TurnChangedDto = typeof TurnChangedDto.Type;
