import { LessonNumber } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

/**
 * One of the Dojo's lessons as its list shows it: one a later session agrees before its tutor
 * proposed anything, one proposed and being agreed in the chat, or one published that can be
 * studied; `duration` is in minutes, and `warmup` is null for a first lesson or a published one.
 */
export const LessonSummary = Schema.Union([
  Schema.Struct({ number: LessonNumber, status: Schema.Literal("agreeing") }),
  Schema.Struct({
    number: LessonNumber,
    status: Schema.Literals(["proposed", "published"]),
    title: Schema.String,
    objective: Schema.String,
    duration: Schema.Int,
    warmup: Schema.NullOr(Schema.String),
  }),
]);
export type LessonSummary = typeof LessonSummary.Type;

/** A listed lesson whose proposal or frontmatter gives its title, objective and duration. */
export type OutlinedLessonSummary = Exclude<LessonSummary, { readonly status: "agreeing" }>;
