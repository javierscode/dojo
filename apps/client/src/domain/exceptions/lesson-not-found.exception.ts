import * as Schema from "effect/Schema";

export class LessonNotFoundException extends Schema.TaggedError<
  LessonNotFoundException,
  { readonly brand: unique symbol }
>()("LessonNotFoundException", {}) {}
