import * as Api from "@dojo/api-schema";
import { DateTime, Option } from "effect";
import type { TranscriptEntry, TranscriptEvent } from "../entities/transcript-entry.entity";

/** The conversation a transcript holds, as the learner reads it in the chat. */
export const conversationOf = (entries: ReadonlyArray<TranscriptEntry>): Api.Conversation =>
  entries.reduce<Api.Conversation>(
    (conversation, { event }) => Api.applyToConversation(conversation, toConversationEvent(event)),
    Api.NO_CONVERSATION,
  );

/**
 * The conversation with a date row before the first item of each day, in the Mac's time zone, as
 * a closed session reads.
 */
export const datedConversationOf = (entries: ReadonlyArray<TranscriptEntry>): Api.Conversation => {
  let conversation = Api.NO_CONVERSATION;
  let day: string | null = null;
  for (const { at, event } of entries) {
    const next = Api.applyToConversation(conversation, toConversationEvent(event));
    const date = new Date(DateTime.toEpochMillis(at));
    const start = conversation.items.length;
    conversation = next;
    if (next.items.length === start || date.toDateString() === day) continue;
    day = date.toDateString();
    const row: Api.TranscriptDateDto = { kind: "date", at: date.toISOString() };
    conversation = {
      ...next,
      items: [...next.items.slice(0, start), row, ...next.items.slice(start)],
    };
  }
  return conversation;
};

/**
 * The tutor's summary of a lesson: its last message written after it gave its feedback at
 * `givenAt`. That moment falls inside the give_feedback call, and the tutor's text never runs
 * across a tool call, so no message is cut in two.
 */
export const summaryOf = (
  entries: ReadonlyArray<TranscriptEntry>,
  givenAt: DateTime.Utc,
): Option.Option<string> => {
  const after = entries.filter((entry) => DateTime.isGreaterThan(entry.at, givenAt));
  const messages = conversationOf(after).items.filter(
    (item): item is Api.TranscriptMessageDto => item.kind === "message" && item.role === "tutor",
  );
  return Option.map(Option.fromUndefinedOr(messages.at(-1)), (message) => message.text);
};

// Main stores a tool's activity under the name the client receives it by.
function toConversationEvent(event: TranscriptEvent): Api.ConversationEvent {
  switch (event._tag) {
    case "ToolActivity":
      return { ...event, _tag: "ToolActivityChanged" };
    case "LessonFinished":
      return { _tag: "LessonFinished", number: event.number };
    case "MessageQueued":
      return {
        _tag: "MessageQueued",
        id: event.id,
        text: event.text,
        from: event.from,
        lessonFinished: event.lessonFinished ?? null,
      };
    case "TurnFailed":
      return {
        _tag: "TurnFailed",
        failure: event.failure,
        retryAt: Option.getOrNull(Option.map(event.retryAt, DateTime.formatIso)),
      };
    default:
      return event;
  }
}
