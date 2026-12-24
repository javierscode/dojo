import * as Schema from "effect/Schema";

/** The block isn't marked `answer`, so it records no answer. */
export const BlockNotAnswerableErrorDto = Schema.TaggedStruct("BlockNotAnswerable", {});
export type BlockNotAnswerableErrorDto = typeof BlockNotAnswerableErrorDto.Type;
