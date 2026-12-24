import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const ListLessonsRequestDto = Schema.Struct({ dojoId: DojoId });
export type ListLessonsRequestDto = typeof ListLessonsRequestDto.Type;
