import { Effort, ModelId } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

/** A model Claude offers, with the effort levels it takes; none when it takes no effort. */
export class Model extends Schema.Class<Model, { readonly brand: unique symbol }>("Model")({
  id: ModelId,
  name: Schema.String,
  description: Schema.String,
  efforts: Schema.Array(Effort),
}) {}
