import * as Schema from "effect/Schema";

export class NoApiKeyException extends Schema.TaggedError<
  NoApiKeyException,
  { readonly brand: unique symbol }
>()("NoApiKeyException", {}) {}
