import { Schema } from "effect";

export class SessionNotFoundException extends Schema.TaggedError<
  SessionNotFoundException,
  { readonly brand: unique symbol }
>()("SessionNotFoundException", {}) {}
