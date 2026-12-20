import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Phase } from "../../value-objects/phase.vo";
import { Turn } from "../../value-objects/turn.vo";

export const DojoDto = Schema.Struct({
  id: DojoId,
  name: Schema.String,
  phase: Phase,
  turn: Turn,
});
export type DojoDto = typeof DojoDto.Type;
