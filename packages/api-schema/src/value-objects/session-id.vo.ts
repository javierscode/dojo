import * as Schema from "effect/Schema";

// A UUID, because the id names the session's transcript file and must never carry a path.
export const SessionId = Schema.String.pipe(
  Schema.check(Schema.isUUID()),
  Schema.brand("SessionId"),
);
export type SessionId = typeof SessionId.Type;
