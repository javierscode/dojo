import * as Schema from "effect/Schema";

export const ApiKey = Schema.NonEmptyString.pipe(Schema.brand("ApiKey"));
export type ApiKey = typeof ApiKey.Type;
