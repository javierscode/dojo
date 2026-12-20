import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

export const SessionStartedDto = Schema.TaggedStruct("SessionStarted", {
  dojoId: DojoId,
  seq: Seq,
});
export type SessionStartedDto = typeof SessionStartedDto.Type;
