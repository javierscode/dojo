import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";
import { TurnFailure } from "../../value-objects/turn-failure.vo";

export const TurnFailedDto = Schema.TaggedStruct("TurnFailed", {
  dojoId: DojoId,
  seq: Seq,
  failure: TurnFailure,
  retryAt: Schema.NullOr(Schema.String),
});
export type TurnFailedDto = typeof TurnFailedDto.Type;
