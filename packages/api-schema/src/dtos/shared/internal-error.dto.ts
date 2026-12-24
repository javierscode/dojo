import * as Schema from "effect/Schema";

export const InternalErrorDto = Schema.TaggedStruct("InternalError", {});
export type InternalErrorDto = typeof InternalErrorDto.Type;
