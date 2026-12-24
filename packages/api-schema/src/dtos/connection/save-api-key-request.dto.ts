import * as Schema from "effect/Schema";
import { ApiKey } from "../../value-objects/api-key.vo";

export const SaveApiKeyRequestDto = Schema.Struct({ key: ApiKey });
export type SaveApiKeyRequestDto = typeof SaveApiKeyRequestDto.Type;
