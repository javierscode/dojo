import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

/** The learner hasn't finished the lesson, so there is nothing to give feedback on yet. */
export class LessonNotFinishedException extends Schema.TaggedError<
  LessonNotFinishedException,
  { readonly brand: unique symbol }
>()("LessonNotFinishedException", { number: LessonNumber }) {}
