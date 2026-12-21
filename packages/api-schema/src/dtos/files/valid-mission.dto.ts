import * as Schema from "effect/Schema";

/** A `MISSION.md` that meets its contract; `why` and each item are Markdown. */
export const ValidMissionDto = Schema.Struct({
  kind: Schema.Literal("valid"),
  name: Schema.String,
  why: Schema.String,
  successLooksLike: Schema.Array(Schema.String),
  constraints: Schema.Array(Schema.String),
  outOfScope: Schema.Array(Schema.String),
});
export type ValidMissionDto = typeof ValidMissionDto.Type;
