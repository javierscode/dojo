import * as Schema from "effect/Schema";

export class EffortNotSupportedException extends Schema.TaggedError<
  EffortNotSupportedException,
  { readonly brand: unique symbol }
>()("EffortNotSupportedException", {}) {}
