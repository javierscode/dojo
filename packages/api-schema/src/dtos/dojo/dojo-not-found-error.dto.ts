import * as Schema from "effect/Schema";

export const DojoNotFoundErrorDto = Schema.TaggedStruct("DojoNotFound", {});
export type DojoNotFoundErrorDto = typeof DojoNotFoundErrorDto.Type;
