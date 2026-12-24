import {
  ActivityStatus,
  applyToConversation,
  LessonNumber,
  MessageSender,
  QueuedMessageId,
  Seq,
  SessionId,
  Turn,
  TurnFailure,
} from "@dojo/api-schema";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { Message } from "@/domain/value-objects/message.vo";

/** The tutor's message is its text; the learner's keeps the passages it quotes in place. */
export const TranscriptMessage = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("message"),
    role: Schema.Literal("tutor"),
    text: Schema.String,
  }),
  Schema.Struct({
    kind: Schema.Literal("message"),
    role: Schema.Literal("learner"),
    segments: Message,
  }),
]);
export type TranscriptMessage = typeof TranscriptMessage.Type;

export const TranscriptActivity = Schema.Struct({
  kind: Schema.Literal("activity"),
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});
export type TranscriptActivity = typeof TranscriptActivity.Type;

/** A turn that failed; `retryAt` is when a usage limit resets, as an ISO instant. */
export const TranscriptFailure = Schema.Struct({
  kind: Schema.Literal("failure"),
  failure: TurnFailure,
  retryAt: Schema.NullOr(Schema.String),
});
export type TranscriptFailure = typeof TranscriptFailure.Type;

/** Where Dojo quit while the tutor's turn was open. */
export const TranscriptStoppedOnQuit = Schema.Struct({ kind: Schema.Literal("stopped-on-quit") });
export type TranscriptStoppedOnQuit = typeof TranscriptStoppedOnQuit.Type;

/** Something that happened in the Dojo, between the messages, such as a lesson finished. */
export const TranscriptEventLine = Schema.Struct({
  kind: Schema.Literal("event"),
  text: Schema.String,
});
export type TranscriptEventLine = typeof TranscriptEventLine.Type;

/** Where a new day starts in a closed session; `at` is its first item's ISO instant. */
export const TranscriptDate = Schema.Struct({ kind: Schema.Literal("date"), at: Schema.String });
export type TranscriptDate = typeof TranscriptDate.Type;

export const TranscriptItem = Schema.Union([
  TranscriptMessage,
  TranscriptActivity,
  TranscriptFailure,
  TranscriptStoppedOnQuit,
  TranscriptEventLine,
  TranscriptDate,
]);
export type TranscriptItem = typeof TranscriptItem.Type;

/**
 * A message waiting for the tutor's turn to end; the learner can still delete their own.
 * `lessonFinished` names the lesson an app message reports finished.
 */
export const QueuedMessage = Schema.Struct({
  id: QueuedMessageId,
  segments: Message,
  from: MessageSender,
  lessonFinished: Schema.NullOr(LessonNumber),
});
export type QueuedMessage = typeof QueuedMessage.Type;

/** The session before the live one, folded into the live chat's first row, and its lesson. */
export const PreviousSession = Schema.Struct({ sessionId: SessionId, lesson: LessonNumber });
export type PreviousSession = typeof PreviousSession.Type;

/** An event pushed on the Dojo's topic, as the transcript applies it. */
export type TranscriptEvent =
  | { readonly _tag: "SessionStarted"; readonly seq: Seq }
  | { readonly _tag: "LearnerMessage"; readonly seq: Seq; readonly segments: Message }
  | { readonly _tag: "LessonFinished"; readonly seq: Seq; readonly number: LessonNumber }
  | { readonly _tag: "TutorTextDelta"; readonly seq: Seq; readonly text: string }
  | { readonly _tag: "TurnChanged"; readonly seq: Seq; readonly turn: Turn }
  | {
      readonly _tag: "ToolActivityChanged";
      readonly seq: Seq;
      readonly id: string;
      readonly label: string;
      readonly status: ActivityStatus;
    }
  | {
      readonly _tag: "MessageQueued";
      readonly seq: Seq;
      readonly id: QueuedMessageId;
      readonly segments: Message;
      readonly from: MessageSender;
      readonly lessonFinished: LessonNumber | null;
    }
  | { readonly _tag: "QueuedMessageSent"; readonly seq: Seq; readonly id: QueuedMessageId }
  | { readonly _tag: "QueuedMessageDeleted"; readonly seq: Seq; readonly id: QueuedMessageId }
  | {
      readonly _tag: "TurnFailed";
      readonly seq: Seq;
      readonly failure: TurnFailure;
      readonly retryAt: string | null;
    }
  | { readonly _tag: "TurnEnded"; readonly seq: Seq; readonly reason: "stopped-on-quit" };

/** The Dojo's conversation as of `seq`. */
export class Transcript extends Schema.Class<Transcript, { readonly brand: unique symbol }>(
  "Transcript",
)({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(TranscriptItem),
  queued: Schema.Array(QueuedMessage),
  /** Whether the turn the tutor last wrote in is still open, so a delta goes on with its message. */
  tutorWriting: Schema.Boolean.pipe(Schema.withConstructorDefault(Effect.succeed(false))),
  /** Null in the Dojo's first session and in a closed one. */
  previous: Schema.NullOr(PreviousSession).pipe(
    Schema.withConstructorDefault(Effect.succeed(null)),
  ),
}) {
  /** Whether the learner has said anything yet, queued messages included. */
  get learnerHasWritten(): boolean {
    return (
      this.items.some((item) => item.kind === "message" && item.role === "learner") ||
      this.queued.some((message) => message.from === "learner")
    );
  }

  /** The index of the auth failure that ends the conversation on the learner's turn, if any. */
  get authFailureAt(): number | null {
    const last = this.items.at(-1);
    return this.turn === "learner" && last?.kind === "failure" && last.failure === "auth"
      ? this.items.length - 1
      : null;
  }

  /** The transcript after `event`, or this one when it already holds it. */
  apply(event: TranscriptEvent): Transcript {
    if (event.seq <= this.seq) return this;
    return new Transcript({
      ...applyToConversation(this, event),
      seq: event.seq,
      turn: event._tag === "TurnChanged" ? event.turn : this.turn,
      previous: this.previous,
    });
  }
}
