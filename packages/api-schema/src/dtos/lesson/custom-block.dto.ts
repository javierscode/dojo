import * as Schema from "effect/Schema";

/** Its HTML is served on its own, into a sandboxed frame; `answer` makes it a practice panel. */
export const CustomBlockDto = Schema.TaggedStruct("Custom", {
  id: Schema.String,
  answer: Schema.Boolean,
});
export type CustomBlockDto = typeof CustomBlockDto.Type;
