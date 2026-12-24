import { Schema } from "effect";

const Issue = Schema.Struct({ line: Schema.Int, message: Schema.String });

/** The lesson file breaks the spec's rules, as each issue says on its line; warnings come along. */
export class LessonInvalidException extends Schema.TaggedError<
  LessonInvalidException,
  { readonly brand: unique symbol }
>()("LessonInvalidException", {
  issues: Schema.NonEmptyArray(Issue),
  warnings: Schema.Array(Issue),
}) {}
