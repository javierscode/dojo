import * as Api from "@dojo/api-schema";
import { DateTime, Option } from "effect";
import type { TranscriptEntry, TranscriptEvent } from "../entities/transcript-entry.entity";

/** The conversation a transcript holds, as the learner reads it in the chat. */
export const conversationOf = (entries: ReadonlyArray<TranscriptEntry>): Api.Conversation =>
  entries.reduce<Api.Conversation>(
    (conversation, { event }) => Api.applyToConversation(conversation, toConversationEvent(event)),
    { items: [], queued: [] },
  );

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
