import { Schema } from "effect";
import { BlockId } from "../value-objects/block-id.vo";

export class OptionAlreadyPickedException extends Schema.TaggedError<
  OptionAlreadyPickedException,
  { readonly brand: unique symbol }
>()("OptionAlreadyPickedException", { blockId: BlockId, option: Schema.Int }) {}
