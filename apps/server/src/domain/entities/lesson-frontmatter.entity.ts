import { WebUrl } from "@dojo/api-schema";
import { Schema } from "effect";

/** What a lesson file's frontmatter says about the lesson. */
export class LessonFrontmatter extends Schema.Class<
  LessonFrontmatter,
  { readonly brand: unique symbol }
>("LessonFrontmatter")({
  title: Schema.NonEmptyString,
  objective: Schema.NonEmptyString,
  /** Estimated minutes. */
  duration: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
  primarySource: Schema.Struct({ title: Schema.NonEmptyString, url: WebUrl }),
}) {}
