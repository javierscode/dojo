import type { Transcript } from "../../../domain/entities/transcript.entity";
import { ActivityLine } from "./ActivityLine";
import { TurnIndicator } from "./TurnIndicator";

export type ChatThreadProps = { transcript: Transcript };

/**
 * The conversation: the learner's messages as bubbles, the tutor's as plain text, and its tools as
 * quiet lines.
 */
export function ChatThread({ transcript }: ChatThreadProps) {
  return (
    <div className="flex flex-col gap-5">
      <div role="log" aria-label="Conversation" className="flex flex-col gap-5 leading-relaxed">
        {transcript.items.map((item, index) =>
          // The transcript only grows, and a tool's line is replaced where it stands, so an item
          // keeps its index.
          item.kind === "activity" ? (
            <ActivityLine key={index} activity={item} />
          ) : item.role === "learner" ? (
            <article
              key={index}
              className="ml-auto max-w-[85%] rounded-2xl bg-secondary px-3.5 py-2 whitespace-pre-wrap"
            >
              {item.text}
            </article>
          ) : (
            <article key={index} className="whitespace-pre-wrap">
              {item.text}
            </article>
          ),
        )}
      </div>
      <TurnIndicator turn={transcript.turn} />
    </div>
  );
}
