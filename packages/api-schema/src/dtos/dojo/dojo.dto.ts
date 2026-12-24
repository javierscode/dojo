import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Effort } from "../../value-objects/effort.vo";
import { ModelId } from "../../value-objects/model-id.vo";
import { Phase } from "../../value-objects/phase.vo";
import { Turn } from "../../value-objects/turn.vo";

export const DojoDto = Schema.Struct({
  id: DojoId,
  name: Schema.String,
  phase: Phase,
  turn: Turn,
  model: Schema.NullOr(ModelId),
  effort: Schema.NullOr(Effort),
  /** Once true, the interview has moved aside for good, whatever the mission says since. */
  missionSaved: Schema.Boolean,
  archived: Schema.Boolean,
});
export type DojoDto = typeof DojoDto.Type;
