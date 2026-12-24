import * as Schema from "effect/Schema";

/** The tutor has not written `MISSION.md` yet. */
export const MissingMissionDto = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingMissionDto = typeof MissingMissionDto.Type;
