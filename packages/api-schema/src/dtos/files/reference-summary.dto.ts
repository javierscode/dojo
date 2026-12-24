import * as Schema from "effect/Schema";
import { ReferenceSlug } from "../../value-objects/reference-slug.vo";

/** A reference as its list shows it; `title` is null for one that breaks its contract. */
export const ReferenceSummaryDto = Schema.Struct({
  slug: ReferenceSlug,
  title: Schema.NullOr(Schema.String),
});
export type ReferenceSummaryDto = typeof ReferenceSummaryDto.Type;
