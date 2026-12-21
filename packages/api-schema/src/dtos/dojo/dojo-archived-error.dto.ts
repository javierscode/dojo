import * as Schema from "effect/Schema";

/** The Dojo is archived, so nothing reaches its tutor until it is restored. */
export const DojoArchivedErrorDto = Schema.TaggedStruct("DojoArchived", {});
export type DojoArchivedErrorDto = typeof DojoArchivedErrorDto.Type;
