import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const ArchiveDojoRequestDto = Schema.Struct({ dojoId: DojoId });
export type ArchiveDojoRequestDto = typeof ArchiveDojoRequestDto.Type;
