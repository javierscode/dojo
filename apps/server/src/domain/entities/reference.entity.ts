import { Schema } from "effect";

/** A file in `reference/`, as the tutor wrote it; its slug is its name without `.md`. */
export class Reference extends Schema.Class<Reference, { readonly brand: unique symbol }>(
  "Reference",
)({
  slug: Schema.String,
  text: Schema.String,
}) {}
