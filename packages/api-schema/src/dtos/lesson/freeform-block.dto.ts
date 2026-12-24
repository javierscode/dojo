import * as Schema from "effect/Schema";

/** The solution stays on the server until the learner has written something. */
export const FreeformBlockDto = Schema.TaggedStruct("Freeform", {
  id: Schema.String,
  warmup: Schema.Boolean,
  mode: Schema.Literals(["recall", "write", "code"]),
  /** What the `code` mode's editor highlights; null when the tutor named none. */
  language: Schema.NullOr(Schema.String),
  prompt: Schema.String,
});
export type FreeformBlockDto = typeof FreeformBlockDto.Type;
