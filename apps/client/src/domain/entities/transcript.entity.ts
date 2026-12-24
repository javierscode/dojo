import { ActivityStatus, applyToTranscriptItems, Seq, Turn } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

export const TranscriptMessage = Schema.Struct({
  kind: Schema.Literal("message"),
  role: Schema.Literals(["tutor", "learner"]),
  text: Schema.String,
});
export type TranscriptMessage = typeof TranscriptMessage.Type;

export const TranscriptActivity = Schema.Struct({
  kind: Schema.Literal("activity"),
  id: Schema.String,
  label: Schema.String,
  status: ActivityStatus,
});
export type TranscriptActivity = typeof TranscriptActivity.Type;

export const TranscriptItem = Schema.Union([TranscriptMessage, TranscriptActivity]);
export type TranscriptItem = typeof TranscriptItem.Type;

/** An event pushed on the Dojo's topic, as the transcript applies it. */
export type TranscriptEvent =
  | { readonly _tag: "SessionStarted"; readonly seq: Seq }
  | { readonly _tag: "LearnerMessage"; readonly seq: Seq; readonly text: string }
  | { readonly _tag: "TutorTextDelta"; readonly seq: Seq; readonly text: string }
  | { readonly _tag: "TurnChanged"; readonly seq: Seq; readonly turn: Turn }
  | {
      readonly _tag: "ToolActivityChanged";
      readonly seq: Seq;
      readonly id: string;
      readonly label: string;
      readonly status: ActivityStatus;
    };

/** The Dojo's conversation as of `seq`. */
export class Transcript extends Schema.Class<Transcript, { readonly brand: unique symbol }>(
  "Transcript",
)({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(TranscriptItem),
}) {
  /** The transcript after `event`, or this one when it already holds it. */
  apply(event: TranscriptEvent): Transcript {
    if (event.seq <= this.seq) return this;
    return new Transcript({
      seq: event.seq,
      turn: event._tag === "TurnChanged" ? event.turn : this.turn,
      items: applyToTranscriptItems(this.items, event),
    });
  }
}
