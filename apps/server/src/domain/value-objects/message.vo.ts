import { LessonNumber, ReferenceSlug } from "@dojo/api-schema";
import { Schema } from "effect";

const Visible = Schema.String.pipe(Schema.check(Schema.isPattern(/\S/)));

export const TextSegment = Schema.TaggedStruct("Text", { text: Schema.String });
export type TextSegment = typeof TextSegment.Type;

/**
 * Where a passage was selected: a lesson's block, `label` naming it as the lesson shows it, such
 * as "quiz 01", with "prose" as the block of any text outside a panel; or a Dojo view.
 */
export const PassageSource = Schema.Union([
  Schema.TaggedStruct("LessonBlock", {
    lesson: LessonNumber,
    // BlockId's rule without its brand, so the segments the conversation projects read back as
    // a message.
    blockId: Schema.String.pipe(Schema.check(Schema.isPattern(/^[A-Za-z0-9_-]+$/))),
    label: Schema.String,
  }),
  Schema.TaggedStruct("View", { view: Schema.Literal("mission") }),
  Schema.TaggedStruct("View", {
    view: Schema.Literal("reference"),
    slug: ReferenceSlug,
    title: Schema.String,
  }),
]);
export type PassageSource = typeof PassageSource.Type;

export const PassageSegment = Schema.TaggedStruct("Passage", {
  text: Visible,
  source: PassageSource,
});
export type PassageSegment = typeof PassageSegment.Type;

export const MessageSegment = Schema.Union([TextSegment, PassageSegment]);
export type MessageSegment = typeof MessageSegment.Type;

/** What the learner writes: text as typed, with the passages it quotes in place. */
export const Message = Schema.Array(MessageSegment).pipe(
  Schema.check(
    Schema.makeFilter((segments) =>
      segments.some((segment) => segment._tag === "Passage" || /\S/.test(segment.text)),
    ),
  ),
);
export type Message = typeof Message.Type;
