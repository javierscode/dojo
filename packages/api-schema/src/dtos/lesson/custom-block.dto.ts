import * as Schema from "effect/Schema";

/**
 * Its HTML is served on its own, into a sandboxed frame; `answer` makes it a practice panel.
 * `value` is the answer it recorded and `state` its UI state, each null until it sets one.
 * `version` changes whenever its HTML does.
 */
export const CustomBlockDto = Schema.TaggedStruct("Custom", {
  id: Schema.String,
  answer: Schema.Boolean,
  value: Schema.Json,
  state: Schema.Json,
  version: Schema.String,
});
export type CustomBlockDto = typeof CustomBlockDto.Type;
