import * as Schema from "effect/Schema";
import { ReferenceSlug } from "../../value-objects/reference-slug.vo";

/** A reference that meets its contract; `markdown` is what follows its title. */
export const ValidReferenceDto = Schema.Struct({
  kind: Schema.Literal("valid"),
  slug: ReferenceSlug,
  title: Schema.String,
  markdown: Schema.String,
});
export type ValidReferenceDto = typeof ValidReferenceDto.Type;
