import { Schema } from "effect";

export class EffortNotSupportedException extends Schema.TaggedError<
  EffortNotSupportedException,
  { readonly brand: unique symbol }
>()("EffortNotSupportedException", {}) {}
