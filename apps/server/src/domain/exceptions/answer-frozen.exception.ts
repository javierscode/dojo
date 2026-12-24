import { Schema } from "effect";
import { BlockId } from "@/domain/value-objects/block-id.vo";

/** The learner revealed the block's solution, which froze its answer. */
export class AnswerFrozenException extends Schema.TaggedError<
  AnswerFrozenException,
  { readonly brand: unique symbol }
>()("AnswerFrozenException", { blockId: BlockId }) {}
