import * as Schema from "effect/Schema";

/** A mission that meets its contract; `why` and each item are Markdown. */
export const ValidMission = Schema.Struct({
  kind: Schema.Literal("valid"),
  name: Schema.String,
  why: Schema.String,
  successLooksLike: Schema.Array(Schema.String),
  constraints: Schema.Array(Schema.String),
  outOfScope: Schema.Array(Schema.String),
});
export type ValidMission = typeof ValidMission.Type;

/** A mission that breaks its contract, shown as the tutor wrote it. */
export const RawMission = Schema.Struct({ kind: Schema.Literal("raw"), markdown: Schema.String });
export type RawMission = typeof RawMission.Type;

export const MissingMission = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingMission = typeof MissingMission.Type;

/** The Dojo's mission, as the tutor last wrote it. */
export const Mission = Schema.Union([ValidMission, RawMission, MissingMission]);
export type Mission = typeof Mission.Type;
