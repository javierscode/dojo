import * as Schema from "effect/Schema";
import { DojoTopic } from "../../value-objects/dojo-topic.vo";
import { Effort } from "../../value-objects/effort.vo";
import { ModelId } from "../../value-objects/model-id.vo";

/** The model and effort the launcher's chip shows; null or absent leaves either to Claude. */
export const CreateDojoRequestDto = Schema.Struct({
  topic: DojoTopic,
  model: Schema.optionalKey(Schema.NullOr(ModelId)),
  effort: Schema.optionalKey(Schema.NullOr(Effort)),
});
export type CreateDojoRequestDto = typeof CreateDojoRequestDto.Type;
