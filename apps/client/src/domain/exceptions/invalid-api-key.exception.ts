import * as Schema from "effect/Schema";

export class InvalidApiKeyException extends Schema.TaggedError<
  InvalidApiKeyException,
  { readonly brand: unique symbol }
>()("InvalidApiKeyException", {}) {}
