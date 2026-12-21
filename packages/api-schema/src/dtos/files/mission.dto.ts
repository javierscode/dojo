import * as Schema from "effect/Schema";
import { MissingMissionDto } from "./missing-mission.dto";
import { RawMissionDto } from "./raw-mission.dto";
import { ValidMissionDto } from "./valid-mission.dto";

export const MissionDto = Schema.Union([ValidMissionDto, RawMissionDto, MissingMissionDto]);
export type MissionDto = typeof MissionDto.Type;
