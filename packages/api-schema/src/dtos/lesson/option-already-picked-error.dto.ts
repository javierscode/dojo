import * as Schema from "effect/Schema";

export const OptionAlreadyPickedErrorDto = Schema.TaggedStruct("OptionAlreadyPicked", {});
export type OptionAlreadyPickedErrorDto = typeof OptionAlreadyPickedErrorDto.Type;
