import * as Schema from "effect/Schema";

/**
 * A learning record that meets its contract; `body` is Markdown, `lesson` is null when it came
 * from no lesson, and `supersededBy` names the latest record that replaced it.
 */
export const ValidLearningRecordDto = Schema.Struct({
  number: Schema.Int,
  kind: Schema.Literals(["understood", "prior", "corrected", "mission"]),
  lesson: Schema.NullOr(Schema.Int),
  title: Schema.String,
  body: Schema.String,
  supersededBy: Schema.NullOr(Schema.Int),
});
export type ValidLearningRecordDto = typeof ValidLearningRecordDto.Type;
