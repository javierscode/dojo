import { Schema } from "effect";

/** The lesson has no `custom` block by that id. */
export class CustomBlockNotFoundException extends Schema.TaggedError<
  CustomBlockNotFoundException,
  { readonly brand: unique symbol }
>()("CustomBlockNotFoundException", { blockId: Schema.String }) {}
