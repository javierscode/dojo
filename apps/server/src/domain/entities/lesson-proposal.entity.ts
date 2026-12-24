import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

/**
 * The lesson the tutor proposed and the learner is agreeing in the chat; `warmup` says what the
 * warm-up covers, and only a first lesson goes without one.
 */
export class LessonProposal extends Schema.Class<LessonProposal, { readonly brand: unique symbol }>(
  "LessonProposal",
)({
  number: LessonNumber,
  title: Schema.NonEmptyString,
  objective: Schema.NonEmptyString,
  /** Estimated minutes. */
  duration: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  warmup: Schema.Option(Schema.NonEmptyString),
}) {}
