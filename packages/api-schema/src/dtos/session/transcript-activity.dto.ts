import * as Schema from "effect/Schema";
import { ActivityStatus } from "../../value-objects/activity-status.vo";

/** A tool the tutor used, as a line in plain words: never a file name. */
export const TranscriptActivityDto = Schema.Struct({
  kind: Schema.Literal("activity"),
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});
export type TranscriptActivityDto = typeof TranscriptActivityDto.Type;
