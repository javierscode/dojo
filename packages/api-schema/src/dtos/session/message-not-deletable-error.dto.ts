import * as Schema from "effect/Schema";

export const MessageNotDeletableErrorDto = Schema.TaggedStruct("MessageNotDeletable", {});
export type MessageNotDeletableErrorDto = typeof MessageNotDeletableErrorDto.Type;
