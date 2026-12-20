import * as Schema from "effect/Schema";
import { DojoTopic } from "../../value-objects/dojo-topic.vo";

export const CreateDojoRequestDto = Schema.Struct({ topic: DojoTopic });
export type CreateDojoRequestDto = typeof CreateDojoRequestDto.Type;
