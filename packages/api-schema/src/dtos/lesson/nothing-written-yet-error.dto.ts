import * as Schema from "effect/Schema";

/** The solution unlocks once the learner has written something. */
export const NothingWrittenYetErrorDto = Schema.TaggedStruct("NothingWrittenYet", {});
export type NothingWrittenYetErrorDto = typeof NothingWrittenYetErrorDto.Type;
