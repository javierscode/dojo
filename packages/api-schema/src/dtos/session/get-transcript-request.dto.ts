import * as Schema from "effect/Schema";
import { DojoId } from "../../value-objects/dojo-id.vo";

export const GetTranscriptRequestDto = Schema.Struct({ dojoId: DojoId });
export type GetTranscriptRequestDto = typeof GetTranscriptRequestDto.Type;
