import { Schema } from "effect";

export const ApiKey = Schema.NonEmptyString.pipe(Schema.brand("ApiKey"));
export type ApiKey = typeof ApiKey.Type;
