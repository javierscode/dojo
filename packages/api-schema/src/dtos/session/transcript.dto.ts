import * as Schema from "effect/Schema";
import { Seq } from "../../value-objects/seq.vo";
import { Turn } from "../../value-objects/turn.vo";
import { TranscriptMessageDto } from "./transcript-message.dto";

/** The conversation as of `seq`, so the client can drop pushed events it already holds. */
export const TranscriptDto = Schema.Struct({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(TranscriptMessageDto),
});
export type TranscriptDto = typeof TranscriptDto.Type;
