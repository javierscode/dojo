import { Schema } from "effect";

export class MessageNotDeletableException extends Schema.TaggedError<
  MessageNotDeletableException,
  { readonly brand: unique symbol }
>()("MessageNotDeletableException", {}) {}
