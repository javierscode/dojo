import * as Schema from "effect/Schema";

/** The tutor has not written `RESOURCES.md` yet. */
export const MissingResourcesDto = Schema.Struct({ kind: Schema.Literal("missing") });
export type MissingResourcesDto = typeof MissingResourcesDto.Type;
