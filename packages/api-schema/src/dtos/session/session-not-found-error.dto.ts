import * as Schema from "effect/Schema";

/** The Dojo has no such session, live or behind one of its lessons. */
export const SessionNotFoundErrorDto = Schema.TaggedStruct("SessionNotFound", {});
export type SessionNotFoundErrorDto = typeof SessionNotFoundErrorDto.Type;
