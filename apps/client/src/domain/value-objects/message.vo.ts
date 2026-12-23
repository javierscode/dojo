import { LessonNumber, ReferenceSlug } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

const PASSAGE_CAP = 2000;

const TOKEN_LENGTH = 28;

export const TextSegment = Schema.TaggedStruct("Text", { text: Schema.String });
export type TextSegment = typeof TextSegment.Type;

/**
 * Where a passage was selected: a lesson's block, `label` naming it as the lesson shows it, such
 * as "quiz 01", with "prose" as the block of any text outside a panel; or a Dojo view.
 */
export const PassageSource = Schema.Union([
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
export type PassageSource = typeof PassageSource.Type;

export const PassageSegment = Schema.TaggedStruct("Passage", {
  text: Schema.String,
  source: PassageSource,
});
export type PassageSegment = typeof PassageSegment.Type;

export const MessageSegment = Schema.Union([TextSegment, PassageSegment]);
export type MessageSegment = typeof MessageSegment.Type;

/** What the learner writes: text as typed, with the passages it quotes in place. */
export const Message = Schema.Array(MessageSegment);
export type Message = typeof Message.Type;

/**
 * The passage a selection gives: its text with its line breaks and indentation, without trailing
 * whitespace or runs of blank lines, capped at 2000 characters; or null when nothing in it shows.
 */
export function passageOf(selection: string, source: PassageSource): PassageSegment | null {
  const text = selection
    .replace(/[^\S\n]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+|\n+$/g, "");
  if (text === "") return null;
  return { _tag: "Passage", text: truncated(text, PASSAGE_CAP), source };
}

/** What a passage's token shows: the passage's start, on one line. */
export function tokenLabel(passage: PassageSegment): string {
  return truncated(passage.text.replace(/\s+/g, " ").trim(), TOKEN_LENGTH);
}

/** Where a passage comes from, as the learner reads it: "Lesson 4, quiz 01". */
export function sourceLabel(source: PassageSource): string {
  if (source._tag === "LessonBlock") return `Lesson ${source.lesson}, ${source.label}`;
  return source.view === "mission" ? "Mission" : `Reference: ${source.title}`;
}

/** Whether the message says anything: a passage, or text with something visible. */
export function hasContent(message: Message): boolean {
  return message.some((segment) => segment._tag === "Passage" || /\S/.test(segment.text));
}

function truncated(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
