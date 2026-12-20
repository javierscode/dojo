import * as Schema from "effect/Schema";
import { ConnectionMethod } from "../../value-objects/connection-method.vo";

export const UseConnectionRequestDto = Schema.Struct({ method: ConnectionMethod });
export type UseConnectionRequestDto = typeof UseConnectionRequestDto.Type;
