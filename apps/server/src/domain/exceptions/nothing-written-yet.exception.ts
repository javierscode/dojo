import { Schema } from "effect";
import { BlockId } from "@/domain/value-objects/block-id.vo";

/** The solution unlocks once the learner has written something in the block. */
export class NothingWrittenYetException extends Schema.TaggedError<
  NothingWrittenYetException,
  { readonly brand: unique symbol }
>()("NothingWrittenYetException", { blockId: BlockId }) {}
