import { LessonNumber } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

/**
 * One of the Dojo's lessons as its list shows it: a proposed one is being agreed in the chat, and
 * a published one can be studied; `duration` is in minutes, and `warmup` is null for a first
 * lesson or a published one.
 */
export const LessonSummary = Schema.Struct({
  number: LessonNumber,
  status: Schema.Literals(["proposed", "published"]),
  title: Schema.String,
  objective: Schema.String,
  duration: Schema.Int,
  warmup: Schema.NullOr(Schema.String),
});
export type LessonSummary = typeof LessonSummary.Type;
