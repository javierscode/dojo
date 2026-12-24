import * as Schema from "effect/Schema";

export class MessageAlreadySentException extends Schema.TaggedError<
  MessageAlreadySentException,
  { readonly brand: unique symbol }
>()("MessageAlreadySentException", {}) {}
