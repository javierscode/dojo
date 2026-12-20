import { Schema } from "effect";

export class NoConnectionException extends Schema.TaggedError<
  NoConnectionException,
  { readonly brand: unique symbol }
>()("NoConnectionException", {}) {}
