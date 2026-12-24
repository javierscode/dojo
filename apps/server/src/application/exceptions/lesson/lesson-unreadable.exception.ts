import { Schema } from "effect";

/** A published lesson whose file no longer meets the spec's rules. */
export class LessonUnreadableException extends Schema.TaggedError<
  LessonUnreadableException,
  { readonly brand: unique symbol }
>()("LessonUnreadableException", {}) {}
