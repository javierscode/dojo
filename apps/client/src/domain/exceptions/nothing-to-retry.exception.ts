import * as Schema from "effect/Schema";

export class NothingToRetryException extends Schema.TaggedError<
  NothingToRetryException,
  { readonly brand: unique symbol }
>()("NothingToRetryException", {}) {}
