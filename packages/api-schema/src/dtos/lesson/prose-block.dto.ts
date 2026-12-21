import * as Schema from "effect/Schema";

/** Markdown source, which the client renders with GFM, KaTeX and Mermaid. */
export const ProseBlockDto = Schema.TaggedStruct("Prose", { markdown: Schema.String });
export type ProseBlockDto = typeof ProseBlockDto.Type;
