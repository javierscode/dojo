import * as Schema from "effect/Schema";

/** A `MISSION.md` that breaks its contract, shown as the tutor wrote it. */
export const RawMissionDto = Schema.Struct({
  kind: Schema.Literal("raw"),
  markdown: Schema.String,
});
export type RawMissionDto = typeof RawMissionDto.Type;
