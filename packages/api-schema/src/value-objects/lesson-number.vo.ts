import * as Schema from "effect/Schema";

/** The `NNNN` a lesson's file name starts with. */
export const LessonNumber = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(1)),
  Schema.brand("LessonNumber"),
);
export type LessonNumber = typeof LessonNumber.Type;
