import { Schema } from "effect";

export class NothingToRetryException extends Schema.TaggedError<
  NothingToRetryException,
  { readonly brand: unique symbol }
>()("NothingToRetryException", {}) {}
