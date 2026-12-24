import { Schema } from "effect";

/** The lesson has no freeform block by that id. */
export class FreeformBlockNotFoundException extends Schema.TaggedError<
  FreeformBlockNotFoundException,
  { readonly brand: unique symbol }
>()("FreeformBlockNotFoundException", { blockId: Schema.String }) {}
