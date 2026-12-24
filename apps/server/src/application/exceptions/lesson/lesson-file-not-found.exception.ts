import { Schema } from "effect";

export class LessonFileNotFoundException extends Schema.TaggedError<
  LessonFileNotFoundException,
  { readonly brand: unique symbol }
>()("LessonFileNotFoundException", { path: Schema.String }) {}
