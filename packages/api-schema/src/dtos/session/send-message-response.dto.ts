import * as Schema from "effect/Schema";
import { Seq } from "../../value-objects/seq.vo";

export const SendMessageResponseDto = Schema.Struct({ seq: Seq });
export type SendMessageResponseDto = typeof SendMessageResponseDto.Type;
