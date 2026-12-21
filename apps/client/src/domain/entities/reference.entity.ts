import { ReferenceSlug } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

/** A reference as its list shows it; `title` is null for one that breaks its contract. */
export const ReferenceSummary = Schema.Struct({
  slug: ReferenceSlug,
  title: Schema.NullOr(Schema.String),
});
export type ReferenceSummary = typeof ReferenceSummary.Type;

/** A reference that meets its contract; `markdown` is what follows its title. */
export const ValidReference = Schema.Struct({
  kind: Schema.Literal("valid"),
  slug: ReferenceSlug,
  title: Schema.String,
  markdown: Schema.String,
});
export type ValidReference = typeof ValidReference.Type;

/** A reference that breaks its contract, shown as the tutor wrote it. */
export const RawReference = Schema.Struct({
  kind: Schema.Literal("raw"),
  slug: ReferenceSlug,
  markdown: Schema.String,
});
export type RawReference = typeof RawReference.Type;

export const MissingReference = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingReference = typeof MissingReference.Type;

/** One of the Dojo's references, as the tutor last wrote it. */
export const Reference = Schema.Union([ValidReference, RawReference, MissingReference]);
export type Reference = typeof Reference.Type;
