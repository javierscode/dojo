import { Schema } from "effect";

/** The lesson has no quiz by that id, or the quiz has no option by that index. */
export class QuizOptionNotFoundException extends Schema.TaggedError<
  QuizOptionNotFoundException,
  { readonly brand: unique symbol }
>()("QuizOptionNotFoundException", { blockId: Schema.String, option: Schema.Int }) {}
