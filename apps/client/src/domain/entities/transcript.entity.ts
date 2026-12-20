import { Seq, Turn } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

export const TranscriptMessage = Schema.Struct({
  kind: Schema.Literal("message"),
  role: Schema.Literals(["tutor", "learner"]),
  text: Schema.String,
});
export type TranscriptMessage = typeof TranscriptMessage.Type;

/** An event pushed on the Dojo's topic, as the transcript applies it. */
export type TranscriptEvent =
  | { readonly _tag: "SessionStarted"; readonly seq: Seq }
  | { readonly _tag: "LearnerMessage"; readonly seq: Seq; readonly text: string }
  | { readonly _tag: "TutorTextDelta"; readonly seq: Seq; readonly text: string }
  | { readonly _tag: "TurnChanged"; readonly seq: Seq; readonly turn: Turn };

/** The Dojo's conversation as of `seq`. */
export class Transcript extends Schema.Class<Transcript, { readonly brand: unique symbol }>(
  "Transcript",
)({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(TranscriptMessage),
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
    }
  }
}

// A delta extends the tutor's last message unless the learner has spoken since, as the server reads it.
function withTutorText(
  items: ReadonlyArray<TranscriptMessage>,
  text: string,
): ReadonlyArray<TranscriptMessage> {
  const last = items.at(-1);
  return last?.role === "tutor"
    ? [...items.slice(0, -1), { ...last, text: last.text + text }]
    : [...items, { kind: "message", role: "tutor", text }];
}
