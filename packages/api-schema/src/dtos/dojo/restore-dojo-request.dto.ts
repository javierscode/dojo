import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const RestoreDojoRequestDto = Schema.Struct({ dojoId: DojoId });
export type RestoreDojoRequestDto = typeof RestoreDojoRequestDto.Type;
