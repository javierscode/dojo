import { Effort, ModelId } from "@dojo/api-schema";
import { Option, Schema } from "effect";

/** A model the provider offers, with the effort levels it takes; none when it takes no effort. */
export class ModelInfo extends Schema.Class<ModelInfo, { readonly brand: unique symbol }>(
  "ModelInfo",
)({
  id: ModelId,
  name: Schema.String,
  description: Schema.String,
  efforts: Schema.Array(Effort),
}) {
  /** Default, no level, suits every model. */
  supports(effort: Option.Option<Effort>): boolean {
    return Option.match(effort, {
      onNone: () => true,
      onSome: (level) => this.efforts.includes(level),
    });
  }
}
