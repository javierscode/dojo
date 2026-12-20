import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const RetryTurnRequestDto = Schema.Struct({ dojoId: DojoId });
export type RetryTurnRequestDto = typeof RetryTurnRequestDto.Type;
