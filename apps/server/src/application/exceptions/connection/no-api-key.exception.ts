import { Schema } from "effect";

export class NoApiKeyException extends Schema.TaggedError<
  NoApiKeyException,
  { readonly brand: unique symbol }
>()("NoApiKeyException", {}) {}
