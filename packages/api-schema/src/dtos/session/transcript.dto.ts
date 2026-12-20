import * as Schema from "effect/Schema";
import { Seq } from "../../value-objects/seq.vo";
import { Turn } from "../../value-objects/turn.vo";
import type { LearnerMessageDto } from "./learner-message.dto";
import type { SessionStartedDto } from "./session-started.dto";
import type { ToolActivityChangedDto } from "./tool-activity-changed.dto";
import { TranscriptActivityDto } from "./transcript-activity.dto";
import { TranscriptMessageDto } from "./transcript-message.dto";
import type { TurnChangedDto } from "./turn-changed.dto";
import type { TutorTextDeltaDto } from "./tutor-text-delta.dto";

/** The conversation as of `seq`, so the client can drop pushed events it already holds. */
export const TranscriptDto = Schema.Struct({
  seq: Seq,
  turn: Turn,
  items: Schema.Array(Schema.Union([TranscriptMessageDto, TranscriptActivityDto])),
});
export type TranscriptDto = typeof TranscriptDto.Type;

/** A Dojo event as the transcript's items read it, whichever Dojo and `seq` it carries. */
export type TranscriptItemsEvent =
  | Omit<SessionStartedDto, "dojoId" | "seq">
  | Omit<LearnerMessageDto, "dojoId" | "seq">
  | Omit<TutorTextDeltaDto, "dojoId" | "seq">
  | Omit<TurnChangedDto, "dojoId" | "seq">
  | Omit<ToolActivityChangedDto, "dojoId" | "seq">;

/**
 * The items after `event`, the same array when it changes none. Main folds its stored events and
 * the client the pushed ones through this, so both read the conversation alike.
 */
export function applyToTranscriptItems(
  items: TranscriptDto["items"],
  event: TranscriptItemsEvent,
): TranscriptDto["items"] {
  switch (event._tag) {
    case "SessionStarted":
    case "TurnChanged":
      return items;
    case "LearnerMessage":
      return [...items, { kind: "message", role: "learner", text: event.text }];
    case "TutorTextDelta":
      return withTutorText(items, event.text);
    case "ToolActivityChanged":
      return withActivity(items, {
        kind: "activity",
        id: event.id,
        label: event.label,
        status: event.status,
      });
  }
}

// A delta extends the tutor's last message unless anything has come since.
function withTutorText(items: TranscriptDto["items"], text: string): TranscriptDto["items"] {
  const last = items.at(-1);
  return last?.kind === "message" && last.role === "tutor"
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
