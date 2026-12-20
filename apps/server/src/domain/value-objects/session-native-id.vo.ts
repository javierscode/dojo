import { Schema } from "effect";

export const SessionNativeId = Schema.NonEmptyString.pipe(Schema.brand("SessionNativeId"));
export type SessionNativeId = typeof SessionNativeId.Type;
