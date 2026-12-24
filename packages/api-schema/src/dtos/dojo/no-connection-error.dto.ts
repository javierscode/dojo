import * as Schema from "effect/Schema";

export const NoConnectionErrorDto = Schema.TaggedStruct("NoConnection", {});
export type NoConnectionErrorDto = typeof NoConnectionErrorDto.Type;
