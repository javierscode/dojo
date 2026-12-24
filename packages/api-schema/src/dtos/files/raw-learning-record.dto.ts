import * as Schema from "effect/Schema";

/** A learning record that breaks its contract, shown as the tutor wrote it. */
export const RawLearningRecordDto = Schema.Struct({
  number: Schema.Int,
  kind: Schema.Null,
  raw: Schema.String,
});
export type RawLearningRecordDto = typeof RawLearningRecordDto.Type;
