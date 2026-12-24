import * as Schema from "effect/Schema";
import { Effort } from "../../value-objects/effort.vo";
import { ModelId } from "../../value-objects/model-id.vo";

export const ModelDto = Schema.Struct({
  id: ModelId,
  name: Schema.String,
  description: Schema.String,
  efforts: Schema.Array(Effort),
});
export type ModelDto = typeof ModelDto.Type;
