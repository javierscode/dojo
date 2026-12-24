import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

/** The feedback names blocks that the lesson doesn't have, or that hold no answer. */
export class FeedbackBlockNotFoundException extends Schema.TaggedError<
  FeedbackBlockNotFoundException,
  { readonly brand: unique symbol }
>()("FeedbackBlockNotFoundException", {
  number: LessonNumber,
  blockIds: Schema.Array(Schema.String),
}) {}
