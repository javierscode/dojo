import * as Schema from "effect/Schema";

export const ModelId = Schema.NonEmptyString.pipe(Schema.brand("ModelId"));
export type ModelId = typeof ModelId.Type;
