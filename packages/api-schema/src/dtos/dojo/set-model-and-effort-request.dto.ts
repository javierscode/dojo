import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Effort } from "../../value-objects/effort.vo";
import { ModelId } from "../../value-objects/model-id.vo";

/** A null effort is Default: the model uses its own level. */
export const SetModelAndEffortRequestDto = Schema.Struct({
  dojoId: DojoId,
  model: ModelId,
  effort: Schema.NullOr(Effort),
});
export type SetModelAndEffortRequestDto = typeof SetModelAndEffortRequestDto.Type;
