import { Schema } from "effect";

export const ModelId = Schema.NonEmptyString.pipe(Schema.brand("ModelId"));
export type ModelId = typeof ModelId.Type;
