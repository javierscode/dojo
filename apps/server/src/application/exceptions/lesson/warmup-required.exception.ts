import { Schema } from "effect";

export class WarmupRequiredException extends Schema.TaggedError<
  WarmupRequiredException,
  { readonly brand: unique symbol }
>()("WarmupRequiredException", {}) {}
