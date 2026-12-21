import { LessonNumber } from "@dojo/api-schema";
import { Schema } from "effect";

/**
 * A file in `lessons/` whose name starts with its number, as the tutor wrote it, valid or not;
 * `parse` reads its blocks.
 */
export class LessonFile extends Schema.Class<LessonFile, { readonly brand: unique symbol }>(
  "LessonFile",
)({
  number: LessonNumber,
  fileName: Schema.String,
  text: Schema.String,
}) {}
