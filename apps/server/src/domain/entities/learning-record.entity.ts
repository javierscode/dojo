import { Schema } from "effect";

/**
 * A file in `learning-records/` whose name starts with its number, as the tutor wrote it;
 * `learningRecordContract` reads its parts.
 */
export class LearningRecord extends Schema.Class<LearningRecord, { readonly brand: unique symbol }>(
  "LearningRecord",
)({
  number: Schema.Int,
  fileName: Schema.String,
  text: Schema.String,
}) {}
