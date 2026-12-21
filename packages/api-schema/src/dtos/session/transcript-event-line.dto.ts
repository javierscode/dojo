import * as Schema from "effect/Schema";

/** Something that happened in the Dojo, between the messages, such as a lesson finished. */
export const TranscriptEventLineDto = Schema.Struct({
  kind: Schema.Literal("event"),
  text: Schema.String,
});
export type TranscriptEventLineDto = typeof TranscriptEventLineDto.Type;
