import {
  ActivityStatus,
  LessonNumber,
  MessageSender,
  QueuedMessageId,
  Seq,
  Turn,
  TurnFailure,
} from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import { Message } from "@/domain/value-objects/message.vo";
import { SessionNativeId } from "@/domain/value-objects/session-native-id.vo";

export const SessionStarted = Schema.TaggedStruct("SessionStarted", { nativeId: SessionNativeId });
// `text` is what the tutor got. A message that quotes passages also keeps the learner's
// `segments`, which the chat shows; any other says no more than its text.
export const LearnerMessage = Schema.TaggedStruct("LearnerMessage", {
  text: Schema.String,
  segments: Schema.optionalKey(Message),
});
// The app's message that the learner finished lesson `number`; `text` is what the tutor got.
export const LessonFinished = Schema.TaggedStruct("LessonFinished", {
  number: LessonNumber,
  text: Schema.String,
});
export const TutorTextDelta = Schema.TaggedStruct("TutorTextDelta", { text: Schema.String });
export const TurnChanged = Schema.TaggedStruct("TurnChanged", { turn: Turn });
// Stored already labelled, so neither the file nor the client ever holds the tool's paths.
export const ToolActivity = Schema.TaggedStruct("ToolActivity", {
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});

// Transcripts written before the app sent messages of its own hold only the learner's. `text`
// and `segments` are as in LearnerMessage.
export const MessageQueued = Schema.TaggedStruct("MessageQueued", {
  id: QueuedMessageId,
  text: Schema.String,
  segments: Schema.optionalKey(Message),
  from: MessageSender.pipe(Schema.withDecodingDefaultKey(Effect.succeed("learner"))),
  lessonFinished: Schema.optionalKey(LessonNumber),
});
export const QueuedMessageSent = Schema.TaggedStruct("QueuedMessageSent", { id: QueuedMessageId });
export const QueuedMessageDeleted = Schema.TaggedStruct("QueuedMessageDeleted", {
  id: QueuedMessageId,
});

// The provider's own message goes to the log, not the transcript: the chat says it in plain words.
export const TurnFailed = Schema.TaggedStruct("TurnFailed", {
  failure: TurnFailure,
  retryAt: Schema.Option(Schema.DateTimeUtc),
});

export const TurnEnded = Schema.TaggedStruct("TurnEnded", {
  reason: Schema.Literal("stopped-on-quit"),
});

export const TranscriptEvent = Schema.Union([
  SessionStarted,
  LearnerMessage,
  LessonFinished,
  TutorTextDelta,
  TurnChanged,
  ToolActivity,
  MessageQueued,
  QueuedMessageSent,
  QueuedMessageDeleted,
  TurnFailed,
  TurnEnded,
]);
export type TranscriptEvent = typeof TranscriptEvent.Type;

/** One line of a session's transcript: the event and the Dojo's `seq` it was given. */
export class TranscriptEntry extends Schema.Class<
  TranscriptEntry,
  { readonly brand: unique symbol }
>("TranscriptEntry")({
  seq: Seq,
  at: Schema.DateTimeUtc,
  event: TranscriptEvent,
}) {}
