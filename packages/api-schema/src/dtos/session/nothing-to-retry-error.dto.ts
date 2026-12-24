import * as Schema from "effect/Schema";

export const NothingToRetryErrorDto = Schema.TaggedStruct("NothingToRetry", {});
export type NothingToRetryErrorDto = typeof NothingToRetryErrorDto.Type;
