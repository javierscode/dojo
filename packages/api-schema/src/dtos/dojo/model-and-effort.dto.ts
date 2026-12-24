import * as Schema from "effect/Schema";
import { Effort } from "../../value-objects/effort.vo";
import { ModelId } from "../../value-objects/model-id.vo";

export const ModelAndEffortDto = Schema.Struct({
  model: ModelId,
  effort: Schema.NullOr(Effort),
});
export type ModelAndEffortDto = typeof ModelAndEffortDto.Type;
