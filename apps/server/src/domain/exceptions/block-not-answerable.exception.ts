import { Schema } from "effect";
import { BlockId } from "@/domain/value-objects/block-id.vo";

/** The `custom` block isn't marked `answer`, so it records no answer. */
export class BlockNotAnswerableException extends Schema.TaggedError<
  BlockNotAnswerableException,
  { readonly brand: unique symbol }
>()("BlockNotAnswerableException", { blockId: BlockId }) {}
