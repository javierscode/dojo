import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const ListReferencesRequestDto = Schema.Struct({ dojoId: DojoId });
export type ListReferencesRequestDto = typeof ListReferencesRequestDto.Type;
