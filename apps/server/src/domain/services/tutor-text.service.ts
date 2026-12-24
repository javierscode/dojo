import type { Message, PassageSource } from "@/domain/value-objects/message.vo";

/**
 * The one text the tutor receives for a message: the learner's text as typed, and each passage
 * where it stands, tagged with its source.
 */
export const toTutorText = (segments: Message): string =>
  segments
    .map((segment) =>
      segment._tag === "Text"
        ? segment.text
        : `<passage ${attributesOf(segment.source)}>${escaped(segment.text)}</passage>`,
    )
    .join("");

function attributesOf(source: PassageSource): string {
  if (source._tag === "LessonBlock") return `lesson="${source.lesson}" block="${source.blockId}"`;
  return source.view === "mission" ? `source="mission"` : `source="reference:${source.slug}"`;
}

// So a passage that quotes markup, or `</passage>` itself, ends only where its tag does.
function escaped(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
