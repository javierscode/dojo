import { Schema } from "effect";

export class NoLiveSessionException extends Schema.TaggedError<
  NoLiveSessionException,
  { readonly brand: unique symbol }
>()("NoLiveSessionException", {}) {}
