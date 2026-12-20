import * as Schema from "effect/Schema";
import { ActivityStatus } from "../../value-objects/activity-status.vo";
import { DojoId } from "../../value-objects/dojo-id.vo";
import { Seq } from "../../value-objects/seq.vo";

/** A tool's line, new or updated: a later event with the same `id` replaces it. */
export const ToolActivityChangedDto = Schema.TaggedStruct("ToolActivityChanged", {
  dojoId: DojoId,
  seq: Seq,
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});
export type ToolActivityChangedDto = typeof ToolActivityChangedDto.Type;
