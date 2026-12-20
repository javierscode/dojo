import * as Schema from "effect/Schema";

export const ActivityStatus = Schema.Literals(["running", "done", "failed"]);
export type ActivityStatus = typeof ActivityStatus.Type;
