import * as Schema from "effect/Schema";

export const NoApiKeyErrorDto = Schema.TaggedStruct("NoApiKey", {});
export type NoApiKeyErrorDto = typeof NoApiKeyErrorDto.Type;
