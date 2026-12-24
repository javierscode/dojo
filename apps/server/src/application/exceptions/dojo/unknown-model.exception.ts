import { Schema } from "effect";

export class UnknownModelException extends Schema.TaggedError<
  UnknownModelException,
  { readonly brand: unique symbol }
>()("UnknownModelException", {}) {}
