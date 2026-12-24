import { Schema } from "effect";

/** The live session's lesson has no feedback yet, or the session published none. */
export class LessonNotReviewedException extends Schema.TaggedError<
  LessonNotReviewedException,
  { readonly brand: unique symbol }
>()("LessonNotReviewedException", {}) {}
