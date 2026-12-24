import * as Api from "@dojo/api-schema";
import { DateTime, Option } from "effect";
import type { TranscriptEntry, TranscriptEvent } from "@/domain/entities/transcript-entry.entity";
import type { Message } from "@/domain/value-objects/message.vo";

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
 * The tutor's summary of a lesson: all it says in the first turn it speaks in after it gave its
 * feedback at `givenAt`, one message per paragraph. That moment falls inside the give_feedback
 * call, and the tutor's text never runs across a tool call, so no message is cut in two.
 */
export const summaryOf = (
  entries: ReadonlyArray<TranscriptEntry>,
  givenAt: DateTime.Utc,
): Option.Option<string> => {
  const after = entries.filter((entry) => DateTime.isGreaterThan(entry.at, givenAt));
  const spoke = after.findIndex(({ event }) => event._tag === "TutorTextDelta");
  if (spoke === -1) return Option.none();
  const end = after.findIndex(({ event }, index) => index > spoke && endsTurn(event));
  const messages = conversationOf(end === -1 ? after : after.slice(0, end)).items.flatMap((item) =>
    item.kind === "message" && item.role === "tutor" ? [item.text] : [],
  );
  return Option.some(messages.join("\n\n"));
};

// The tutor's turn ends when it hands over, or when a message from the learner reaches it.
function endsTurn(event: TranscriptEvent): boolean {
  switch (event._tag) {
    case "TurnChanged":
      return event.turn === "learner";
    case "LearnerMessage":
    case "QueuedMessageSent":
      return true;
    default:
      return false;
  }
}

/** What the learner wrote in a message, which only one that quotes passages stores apart. */
export const segmentsOf = (message: {
  readonly text: string;
  readonly segments?: Message;
}): Message => message.segments ?? [{ _tag: "Text", text: message.text }];

// Main stores a tool's activity under the name the client receives it by.
function toConversationEvent(event: TranscriptEvent): Api.ConversationEvent {
  switch (event._tag) {
    case "ToolActivity":
      return { ...event, _tag: "ToolActivityChanged" };
    case "LearnerMessage":
      return { _tag: "LearnerMessage", segments: segmentsOf(event) };
    case "LessonFinished":
      return { _tag: "LessonFinished", number: event.number };
    case "MessageQueued":
      return {
        _tag: "MessageQueued",
        id: event.id,
        segments: segmentsOf(event),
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
