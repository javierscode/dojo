import { Schema } from "effect";

export class LessonNotFoundException extends Schema.TaggedError<
  LessonNotFoundException,
  { readonly brand: unique symbol }
>()("LessonNotFoundException", {}) {}
