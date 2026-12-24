import * as Schema from "effect/Schema";
import { LessonNumber } from "../../value-objects/lesson-number.vo";
import { ReferenceSlug } from "../../value-objects/reference-slug.vo";

/**
 * Where a passage was selected: a lesson's block, with the label the lesson shows for it, or a
 * Dojo view.
 */
export const PassageSourceDto = Schema.Union([
  Schema.TaggedStruct("LessonBlock", {
    lesson: LessonNumber,
    blockId: Schema.String,
    label: Schema.String,
  }),
  Schema.TaggedStruct("View", { view: Schema.Literal("mission") }),
  Schema.TaggedStruct("View", {
    view: Schema.Literal("reference"),
    slug: ReferenceSlug,
    title: Schema.String,
  }),
]);
export type PassageSourceDto = typeof PassageSourceDto.Type;
