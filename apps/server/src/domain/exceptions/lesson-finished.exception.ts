import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

export class LessonFinishedException extends Schema.TaggedError<
  LessonFinishedException,
  { readonly brand: unique symbol }
>()("LessonFinishedException", { number: LessonNumber }) {}
