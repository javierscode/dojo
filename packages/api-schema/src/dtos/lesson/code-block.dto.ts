import * as Schema from "effect/Schema";

/** `language` is the fence's, or "text" when it names none. */
export const CodeBlockDto = Schema.TaggedStruct("Code", {
  language: Schema.String,
  code: Schema.String,
});
export type CodeBlockDto = typeof CodeBlockDto.Type;
