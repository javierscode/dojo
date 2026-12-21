import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const GetMissionRequestDto = Schema.Struct({ dojoId: DojoId });
export type GetMissionRequestDto = typeof GetMissionRequestDto.Type;
