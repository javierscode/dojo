import * as Schema from "effect/Schema";

/**
 * `answer` is what the learner has written, empty until they write; `solution` stays null until
 * they reveal it, which freezes the answer.
 */
export const FreeformBlockDto = Schema.TaggedStruct("Freeform", {
  id: Schema.String,
  warmup: Schema.Boolean,
  mode: Schema.Literals(["recall", "write", "code"]),
  /** What the `code` mode's editor highlights; null when the tutor named none. */
  language: Schema.NullOr(Schema.String),
  prompt: Schema.String,
  answer: Schema.String,
  solution: Schema.NullOr(Schema.String),
});
export type FreeformBlockDto = typeof FreeformBlockDto.Type;
