import * as Schema from "effect/Schema";

export const InvalidApiKeyErrorDto = Schema.TaggedStruct("InvalidApiKey", {});
export type InvalidApiKeyErrorDto = typeof InvalidApiKeyErrorDto.Type;
