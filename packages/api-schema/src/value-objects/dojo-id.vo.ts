import * as Schema from "effect/Schema";

// A UUID, because the id names the Dojo's folder and must never carry a path.
export const DojoId = Schema.String.pipe(Schema.check(Schema.isUUID()), Schema.brand("DojoId"));
export type DojoId = typeof DojoId.Type;
