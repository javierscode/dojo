import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const StopTurnRequestDto = Schema.Struct({ dojoId: DojoId });
export type StopTurnRequestDto = typeof StopTurnRequestDto.Type;
