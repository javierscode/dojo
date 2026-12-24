import * as Schema from "effect/Schema";
import { ReferenceSlug } from "../../value-objects/reference-slug.vo";

/** A reference that breaks its contract, shown as the tutor wrote it. */
export const RawReferenceDto = Schema.Struct({
  kind: Schema.Literal("raw"),
  slug: ReferenceSlug,
  markdown: Schema.String,
});
export type RawReferenceDto = typeof RawReferenceDto.Type;
