import { ActivityStatus, Seq, Turn } from "@dojo/api-schema";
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
    const next = { seq: event.seq, turn: this.turn, items: this.items };
    switch (event._tag) {
      case "SessionStarted":
        return new Transcript(next);
      case "LearnerMessage":
        return new Transcript({
          ...next,
          items: [...this.items, { kind: "message", role: "learner", text: event.text }],
        });
      case "TutorTextDelta":
        return new Transcript({ ...next, items: withTutorText(this.items, event.text) });
      case "TurnChanged":
        return new Transcript({ ...next, turn: event.turn });
      case "ToolActivityChanged":
        return new Transcript({
          ...next,
          items: withActivity(this.items, {
            kind: "activity",
            id: event.id,
            label: event.label,
            status: event.status,
          }),
        });
    }
  }
}

// A delta extends the tutor's last message unless anything has come since, as the server reads it.
function withTutorText(
  items: ReadonlyArray<TranscriptItem>,
  text: string,
): ReadonlyArray<TranscriptItem> {
  const last = items.at(-1);
  return last?.kind === "message" && last.role === "tutor"
    ? [...items.slice(0, -1), { ...last, text: last.text + text }]
    : [...items, { kind: "message", role: "tutor", text }];
}

// A tool's later event replaces its line where it stands.
function withActivity(
  items: ReadonlyArray<TranscriptItem>,
  line: TranscriptActivity,
): ReadonlyArray<TranscriptItem> {
  const at = items.findIndex((item) => item.kind === "activity" && item.id === line.id);
  return at === -1 ? [...items, line] : items.map((item, index) => (index === at ? line : item));
}
