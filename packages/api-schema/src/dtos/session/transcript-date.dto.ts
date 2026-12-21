import * as Schema from "effect/Schema";

/** Where a new day starts in a closed session; `at` is its first item's ISO instant. */
export const TranscriptDateDto = Schema.Struct({
  kind: Schema.Literal("date"),
  at: Schema.String,
});
export type TranscriptDateDto = typeof TranscriptDateDto.Type;
