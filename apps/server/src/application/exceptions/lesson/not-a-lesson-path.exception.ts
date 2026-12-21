import { Schema } from "effect";

export class NotALessonPathException extends Schema.TaggedError<
  NotALessonPathException,
  { readonly brand: unique symbol }
>()("NotALessonPathException", {}) {}
