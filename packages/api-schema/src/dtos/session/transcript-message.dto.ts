import * as Schema from "effect/Schema";

export const TranscriptMessageDto = Schema.Struct({
  kind: Schema.Literal("message"),
  role: Schema.Literals(["tutor", "learner"]),
  text: Schema.String,
});
export type TranscriptMessageDto = typeof TranscriptMessageDto.Type;
