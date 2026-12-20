import * as Schema from "effect/Schema";

export const TextSegment = Schema.TaggedStruct("Text", { text: Schema.String });
export type TextSegment = typeof TextSegment.Type;

/** What the learner sends, as segments, so passages can join plain text later. */
export const Message = Schema.Array(TextSegment);
export type Message = typeof Message.Type;
