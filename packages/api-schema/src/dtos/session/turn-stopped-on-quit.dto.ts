import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

/** The tutor's turn, cut because Dojo quit while it was open. */
export const TurnStoppedOnQuitDto = Schema.TaggedStruct("TurnEnded", {
  dojoId: DojoId,
  seq: Seq,
  reason: Schema.Literal("stopped-on-quit"),
});
export type TurnStoppedOnQuitDto = typeof TurnStoppedOnQuitDto.Type;
