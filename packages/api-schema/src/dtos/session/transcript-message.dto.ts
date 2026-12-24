import * as Schema from "effect/Schema";
import { MessageSegmentDto } from "../shared/message-segment.dto";

/** The tutor's message is its text; the learner's keeps the passages it quotes in place. */
export const TranscriptMessageDto = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("message"),
    role: Schema.Literal("tutor"),
    text: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("message"),
    role: Schema.Literal("learner"),
    segments: Schema.Array(MessageSegmentDto),
  }),
]);
export type TranscriptMessageDto = typeof TranscriptMessageDto.Type;
