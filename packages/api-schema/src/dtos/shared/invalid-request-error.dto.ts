import * as Schema from "effect/Schema";

export const InvalidRequestErrorDto = Schema.TaggedStruct("InvalidRequest", {});
export type InvalidRequestErrorDto = typeof InvalidRequestErrorDto.Type;
