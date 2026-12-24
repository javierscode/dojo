import { Schema } from "effect";

export const SessionId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("SessionId"),
);
export type SessionId = typeof SessionId.Type;
