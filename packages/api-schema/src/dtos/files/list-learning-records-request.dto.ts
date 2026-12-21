import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const ListLearningRecordsRequestDto = Schema.Struct({ dojoId: DojoId });
export type ListLearningRecordsRequestDto = typeof ListLearningRecordsRequestDto.Type;
