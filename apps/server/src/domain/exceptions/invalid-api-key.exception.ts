import { Schema } from "effect";

export class InvalidApiKeyException extends Schema.TaggedError<
  InvalidApiKeyException,
  { readonly brand: unique symbol }
>()("InvalidApiKeyException", {}) {}
