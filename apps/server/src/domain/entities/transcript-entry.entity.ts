import { ActivityStatus, Seq, Turn } from "@dojo/api-schema";
import { Schema } from "effect";
import { SessionNativeId } from "../value-objects/session-native-id.vo";

export const SessionStarted = Schema.TaggedStruct("SessionStarted", { nativeId: SessionNativeId });
export const LearnerMessage = Schema.TaggedStruct("LearnerMessage", { text: Schema.String });
export const TutorTextDelta = Schema.TaggedStruct("TutorTextDelta", { text: Schema.String });
export const TurnChanged = Schema.TaggedStruct("TurnChanged", { turn: Turn });
// Stored already labelled, so neither the file nor the client ever holds the tool's paths.
export const ToolActivity = Schema.TaggedStruct("ToolActivity", {
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});

export const TranscriptEvent = Schema.Union([
  SessionStarted,
  LearnerMessage,
  TutorTextDelta,
  TurnChanged,
  ToolActivity,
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
