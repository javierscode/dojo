import type { Transcript } from "../../../domain/entities/transcript.entity";
import { TurnIndicator } from "./TurnIndicator";

export type ChatThreadProps = { transcript: Transcript };

/** The conversation: the learner's messages as bubbles, the tutor's as plain text. */
export function ChatThread({ transcript }: ChatThreadProps) {
  return (
    <div className="flex flex-col gap-5">
      <div role="log" aria-label="Conversation" className="flex flex-col gap-5 leading-relaxed">
        {transcript.items.map((item, index) =>
          item.role === "learner" ? (
            <article
              // The transcript only grows, so an item keeps its index.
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
