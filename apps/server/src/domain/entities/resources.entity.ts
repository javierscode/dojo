import { Schema } from "effect";

/** `RESOURCES.md` as the tutor wrote it; `resourcesContract` reads its parts. */
export class Resources extends Schema.Class<Resources, { readonly brand: unique symbol }>(
  "Resources",
)({
  text: Schema.String,
}) {}
