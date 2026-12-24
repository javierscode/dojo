import { Schema } from "effect";

export class MessageAlreadySentException extends Schema.TaggedError<
  MessageAlreadySentException,
  { readonly brand: unique symbol }
>()("MessageAlreadySentException", {}) {}
