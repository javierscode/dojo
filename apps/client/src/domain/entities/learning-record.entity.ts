import * as Schema from "effect/Schema";

export const LearningRecordKind = Schema.Literals(["understood", "prior", "corrected", "mission"]);
export type LearningRecordKind = typeof LearningRecordKind.Type;

/**
 * A learning record that meets its contract; `body` is Markdown, `lesson` is null when it came
 * from no lesson, and `supersededBy` names the latest record that replaced it.
 */
export const ValidLearningRecord = Schema.Struct({
  number: Schema.Int,
  kind: LearningRecordKind,
  lesson: Schema.NullOr(Schema.Int),
  title: Schema.String,
  body: Schema.String,
  supersededBy: Schema.NullOr(Schema.Int),
});
export type ValidLearningRecord = typeof ValidLearningRecord.Type;

/** A learning record that breaks its contract, shown as the tutor wrote it. */
export const RawLearningRecord = Schema.Struct({
  number: Schema.Int,
  kind: Schema.Null,
  raw: Schema.String,
});
export type RawLearningRecord = typeof RawLearningRecord.Type;

/** One of the Dojo's learning records, as the tutor wrote it. */
export const LearningRecord = Schema.Union([ValidLearningRecord, RawLearningRecord]);
export type LearningRecord = typeof LearningRecord.Type;
