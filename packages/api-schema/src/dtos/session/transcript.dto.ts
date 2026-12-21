import * as Schema from "effect/Schema";
import type { LessonNumber } from "../../value-objects/lesson-number.vo";
import { Seq } from "../../value-objects/seq.vo";
import { Turn } from "../../value-objects/turn.vo";
import type { LearnerMessageDto } from "./learner-message.dto";
import type { LessonFinishedDto } from "./lesson-finished.dto";
import type { MessageQueuedDto } from "./message-queued.dto";
import { PreviousSessionDto } from "./previous-session.dto";
import type { QueuedMessageDeletedDto } from "./queued-message-deleted.dto";
import { QueuedMessageDto } from "./queued-message.dto";
import type { QueuedMessageSentDto } from "./queued-message-sent.dto";
import type { SessionStartedDto } from "./session-started.dto";
import type { ToolActivityChangedDto } from "./tool-activity-changed.dto";
import { TranscriptActivityDto } from "./transcript-activity.dto";
import { TranscriptDateDto } from "./transcript-date.dto";
import { TranscriptEventLineDto } from "./transcript-event-line.dto";
import { TranscriptFailureDto } from "./transcript-failure.dto";
import { TranscriptMessageDto } from "./transcript-message.dto";
import { TranscriptStoppedOnQuitDto } from "./transcript-stopped-on-quit.dto";
import type { TurnChangedDto } from "./turn-changed.dto";
import type { TurnFailedDto } from "./turn-failed.dto";
import type { TurnStoppedOnQuitDto } from "./turn-stopped-on-quit.dto";
import type { TutorTextDeltaDto } from "./tutor-text-delta.dto";

/**
 * The conversation as of `seq`, so the client can drop pushed events it already holds. `queued`
 * holds what waits for the tutor's turn to end, in the order sent. `previous` is the live
 * session's predecessor, null in the Dojo's first session and in a closed one.
 */
export const TranscriptDto = Schema.Struct({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(
    Schema.Union([
      TranscriptMessageDto,
      TranscriptActivityDto,
      TranscriptFailureDto,
      TranscriptStoppedOnQuitDto,
      TranscriptEventLineDto,
      TranscriptDateDto,
    ]),
  ),
  queued: Schema.Array(QueuedMessageDto),
  /** Whether the turn the tutor last wrote in is still open, so a delta goes on with its message. */
  tutorWriting: Schema.Boolean,
  previous: Schema.NullOr(PreviousSessionDto),
});
export type TranscriptDto = typeof TranscriptDto.Type;

export type Conversation = Pick<TranscriptDto, "items" | "queued" | "tutorWriting">;

/** The conversation before the Dojo's first event. */
export const NO_CONVERSATION: Conversation = { items: [], queued: [], tutorWriting: false };

/** A Dojo event as the conversation reads it, whichever Dojo and `seq` it carries. */
export type ConversationEvent =
  | Omit<SessionStartedDto, "dojoId" | "seq">
  | Omit<LearnerMessageDto, "dojoId" | "seq">
  | Omit<LessonFinishedDto, "dojoId" | "seq">
  | Omit<TutorTextDeltaDto, "dojoId" | "seq">
  | Omit<TurnChangedDto, "dojoId" | "seq">
  | Omit<ToolActivityChangedDto, "dojoId" | "seq">
  | Omit<MessageQueuedDto, "dojoId" | "seq">
  | Omit<QueuedMessageSentDto, "dojoId" | "seq">
  | Omit<QueuedMessageDeletedDto, "dojoId" | "seq">
  | Omit<TurnFailedDto, "dojoId" | "seq">
  | Omit<TurnStoppedOnQuitDto, "dojoId" | "seq">;

/**
 * The conversation after `event`, the same object when it changes nothing. Main folds its stored
 * events and the client the pushed ones through this, so both read the conversation alike.
 */
export function applyToConversation(
  conversation: Conversation,
  event: ConversationEvent,
): Conversation {
  const { items, queued, tutorWriting } = conversation;
  switch (event._tag) {
    // A turn, or a session, can open without the learner's message, after the tutor's last.
    case "SessionStarted":
      return tutorWriting ? { ...conversation, tutorWriting: false } : conversation;
    // A turn cut short, as archiving cuts it, never hears that its tools ended.
    case "TurnChanged": {
      const cut =
        event.turn === "learner" &&
        items.some((item) => item.kind === "activity" && item.status === "running");
      if (!cut) return tutorWriting ? { ...conversation, tutorWriting: false } : conversation;
      return {
        ...conversation,
        items: items.map((item) =>
          item.kind === "activity" && item.status === "running"
            ? { ...item, status: "failed" }
            : item,
        ),
        tutorWriting: false,
      };
    }
    case "LearnerMessage":
      return {
        ...conversation,
        items: [...items, { kind: "message", role: "learner", segments: event.segments }],
      };
    case "LessonFinished":
      return { ...conversation, items: [...items, finishedLine(event.number)] };
    case "TutorTextDelta":
      return {
        ...conversation,
        items: withTutorText(items, event.text, tutorWriting),
        tutorWriting: true,
      };
    case "ToolActivityChanged":
      return {
        ...conversation,
        items: withActivity(items, {
          kind: "activity",
          id: event.id,
          label: event.label,
          status: event.status,
        }),
      };
    case "MessageQueued":
      return {
        ...conversation,
        queued: [
          ...queued,
          {
            id: event.id,
            segments: event.segments,
            from: event.from,
            lessonFinished: event.lessonFinished,
          },
        ],
      };
    case "QueuedMessageSent": {
      const sent = queued.find((message) => message.id === event.id);
      if (sent === undefined) return conversation;
      return {
        ...conversation,
        items: [
          ...items,
          sent.lessonFinished === null
            ? { kind: "message", role: "learner", segments: sent.segments }
            : finishedLine(sent.lessonFinished),
        ],
        queued: queued.filter((message) => message !== sent),
      };
    }
    case "QueuedMessageDeleted":
      return queued.some((message) => message.id === event.id)
        ? { ...conversation, queued: queued.filter((message) => message.id !== event.id) }
        : conversation;
    case "TurnFailed":
      return {
        ...conversation,
        items: [...items, { kind: "failure", failure: event.failure, retryAt: event.retryAt }],
      };
    case "TurnEnded":
      return {
        ...conversation,
        items: [...items, { kind: "stopped-on-quit" }],
        tutorWriting: false,
      };
  }
}

/** How the chat names the app's message that the learner finished lesson `number`. */
export function lessonFinishedText(number: LessonNumber): string {
  return `Lesson ${number} finished`;
}

// The app's message carries the learner's answers for the tutor; the chat only marks the moment.
function finishedLine(number: LessonNumber): TranscriptEventLineDto {
  return { kind: "event", text: lessonFinishedText(number) };
}

// A delta extends the tutor's last message while it writes it, unless anything has come since.
function withTutorText(
  items: TranscriptDto["items"],
  text: string,
  writing: boolean,
): TranscriptDto["items"] {
  const last = items.at(-1);
  return writing && last?.kind === "message" && last.role === "tutor"
    ? [...items.slice(0, -1), { ...last, text: last.text + text }]
    : [...items, { kind: "message", role: "tutor", text }];
}

// A tool's later event replaces its line where it stands.
function withActivity(
  items: TranscriptDto["items"],
  line: TranscriptActivityDto,
): TranscriptDto["items"] {
  const at = items.findIndex((item) => item.kind === "activity" && item.id === line.id);
  return at === -1 ? [...items, line] : items.map((item, index) => (index === at ? line : item));
}
