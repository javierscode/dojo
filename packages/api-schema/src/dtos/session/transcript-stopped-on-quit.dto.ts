import * as Schema from "effect/Schema";

/** Where Dojo quit while the tutor's turn was open. */
export const TranscriptStoppedOnQuitDto = Schema.Struct({
  kind: Schema.Literal("stopped-on-quit"),
});
export type TranscriptStoppedOnQuitDto = typeof TranscriptStoppedOnQuitDto.Type;
