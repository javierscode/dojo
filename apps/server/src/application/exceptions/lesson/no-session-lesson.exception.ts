import { Schema } from "effect";

/** The live session hasn't published a lesson yet. */
export class NoSessionLessonException extends Schema.TaggedError<
  NoSessionLessonException,
  { readonly brand: unique symbol }
>()("NoSessionLessonException", {}) {}
