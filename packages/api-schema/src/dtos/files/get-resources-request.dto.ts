import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const GetResourcesRequestDto = Schema.Struct({ dojoId: DojoId });
export type GetResourcesRequestDto = typeof GetResourcesRequestDto.Type;
