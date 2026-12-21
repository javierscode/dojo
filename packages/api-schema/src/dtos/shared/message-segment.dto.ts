import * as Schema from "effect/Schema";
import { PassageSourceDto } from "./passage-source.dto";

/** A piece of the learner's message: text as typed, or a passage they quote. */
export const MessageSegmentDto = Schema.Union([
  Schema.TaggedStruct("Text", { text: Schema.String }),
  Schema.TaggedStruct("Passage", { text: Schema.String, source: PassageSourceDto }),
]);
export type MessageSegmentDto = typeof MessageSegmentDto.Type;
