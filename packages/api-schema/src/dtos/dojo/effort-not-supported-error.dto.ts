import * as Schema from "effect/Schema";

export const EffortNotSupportedErrorDto = Schema.TaggedStruct("EffortNotSupported", {});
export type EffortNotSupportedErrorDto = typeof EffortNotSupportedErrorDto.Type;
