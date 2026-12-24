import * as Schema from "effect/Schema";

/** One source the tutor vetted; `note` is Markdown. */
export const Resource = Schema.Struct({
  title: Schema.String,
  url: Schema.String,
  primary: Schema.Boolean,
  note: Schema.String,
});
export type Resource = typeof Resource.Type;

/**
 * Resources that meet their contract; `stillMissing` is Markdown, and so is `peopleToAskNote`,
 * what "People to ask" says outside its list, empty if nothing.
 */
export const ValidResources = Schema.Struct({
  kind: Schema.Literal("valid"),
  toLearnFrom: Schema.Array(Resource),
  peopleToAsk: Schema.Array(Resource),
  peopleToAskNote: Schema.String,
  stillMissing: Schema.String,
});
export type ValidResources = typeof ValidResources.Type;

/** Resources that break their contract, shown as the tutor wrote them. */
export const RawResources = Schema.Struct({ kind: Schema.Literal("raw"), markdown: Schema.String });
export type RawResources = typeof RawResources.Type;

export const MissingResources = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingResources = typeof MissingResources.Type;

/** The Dojo's resources, as the tutor last wrote them. */
export const Resources = Schema.Union([ValidResources, RawResources, MissingResources]);
export type Resources = typeof Resources.Type;
