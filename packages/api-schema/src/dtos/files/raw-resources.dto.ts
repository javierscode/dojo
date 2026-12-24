import * as Schema from "effect/Schema";

/** A `RESOURCES.md` that breaks its contract, shown as the tutor wrote it. */
export const RawResourcesDto = Schema.Struct({
  kind: Schema.Literal("raw"),
  markdown: Schema.String,
});
export type RawResourcesDto = typeof RawResourcesDto.Type;
