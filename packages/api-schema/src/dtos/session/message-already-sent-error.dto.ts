import * as Schema from "effect/Schema";

export const MessageAlreadySentErrorDto = Schema.TaggedStruct("MessageAlreadySent", {});
export type MessageAlreadySentErrorDto = typeof MessageAlreadySentErrorDto.Type;
