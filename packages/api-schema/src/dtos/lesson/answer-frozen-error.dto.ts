import * as Schema from "effect/Schema";

/** The learner revealed the block's solution, which froze its answer. */
export const AnswerFrozenErrorDto = Schema.TaggedStruct("AnswerFrozen", {});
export type AnswerFrozenErrorDto = typeof AnswerFrozenErrorDto.Type;
