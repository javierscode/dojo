import * as Schema from "effect/Schema";

/** No reference has the slug asked for. */
export const MissingReferenceDto = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingReferenceDto = typeof MissingReferenceDto.Type;
