import { Schema } from "effect";
import { BlockId } from "@/domain/value-objects/block-id.vo";

export class QuizAlreadyDoneException extends Schema.TaggedError<
  QuizAlreadyDoneException,
  { readonly brand: unique symbol }
>()("QuizAlreadyDoneException", { blockId: BlockId }) {}
