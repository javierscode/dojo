import * as Schema from "effect/Schema";

/** A Dojo file the tutor writes and the app shows as a view. */
export const DojoFile = Schema.Literals(["mission", "resources", "learning-records", "references"]);
export type DojoFile = typeof DojoFile.Type;
