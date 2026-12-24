import type { ConnectionMethod, LessonNumber, QueuedMessageId } from "@dojo/api-schema";
import { CircleCheckIcon, CircleStopIcon } from "lucide-react";
import { Fragment } from "react";
import type { Transcript } from "@/domain/entities/transcript.entity";
import { ConnectionMethodName } from "@/ui/components/shared/ConnectionMethodName";
import { formatDay } from "@/ui/components/shared/format-day";
import { Markdown } from "@/ui/components/shared/Markdown";
import { ActivityLine } from "./ActivityLine";
import { FailureNotice } from "./FailureNotice";
import { FoldRow } from "./FoldRow";
import { MessageSegments } from "./MessageSegments";
import { QueuedMessage } from "./QueuedMessage";
import { TurnIndicator } from "./TurnIndicator";

/** A closed session's thread is read-only: it leaves out every action. */
export type ChatThreadProps = {
  transcript: Transcript;
  onDeleteQueued?: (id: QueuedMessageId) => void;
  onRetry?: () => void;
  /** The connection in use, which the auth failure and the reconnect name. */
  inUse?: ConnectionMethod | null;
  /** Set once the learner reconnected after the auth failure at this index. */
  reconnectedAt?: number | null;
  onReconnect?: () => void;
  /** Opens the lesson whose session the live one follows. */
  onOpenPrevious?: (lesson: LessonNumber) => void;
  /** How many messages that session holds, null until known. */
  previousMessages?: number | null;
};

/**
 * The conversation, after the session before it folded into one row: the learner's messages as
 * bubbles, the tutor's as Markdown, its tools as quiet lines, what happened in the Dojo as a line
 * between rules, and its failed turns as notices; only the last one, on the learner's turn, offers
 * "Try again", or "Reconnect" for an auth failure until the learner reconnected. A turn cut by
 * quitting Dojo says so in a quiet line. Messages waiting for the tutor's turn to end follow it,
 * below the spinner; only the learner's can be deleted.
 */
export function ChatThread({
  transcript,
  onDeleteQueued,
  onRetry,
  inUse = null,
  reconnectedAt = null,
  onReconnect,
  onOpenPrevious,
  previousMessages = null,
}: ChatThreadProps) {
  const authFailureAt = transcript.authFailureAt;
  const previous = transcript.previous;
  return (
    <div className="flex flex-col gap-5">
      <div role="log" aria-label="Conversation" className="flex flex-col gap-5 leading-relaxed">
        {previous !== null && onOpenPrevious !== undefined ? (
          <FoldRow
            previous={previous}
            messages={previousMessages}
            onOpen={() => onOpenPrevious(previous.lesson)}
          />
        ) : null}
        {transcript.items.map((item, index) =>
          // The transcript only grows, and a tool's line is replaced where it stands, so an item
          // keeps its index.
          item.kind === "activity" ? (
            <ActivityLine key={index} activity={item} />
          ) : item.kind === "failure" ? (
            <Fragment key={index}>
              <FailureNotice
                failure={item}
                onRetry={
                  onRetry !== undefined &&
                  index === transcript.items.length - 1 &&
                  transcript.turn === "learner" &&
                  item.failure !== "auth"
                    ? onRetry
                    : null
                }
                reconnect={
                  onReconnect !== undefined && index === authFailureAt && index !== reconnectedAt
                    ? { inUse, onReconnect }
                    : null
                }
              />
              {index === reconnectedAt && inUse !== null ? (
                <p className="flex items-center gap-2 text-[12.5px] leading-snug text-muted-foreground">
                  <CircleCheckIcon aria-hidden className="size-3.5 flex-none" />
                  Reconnected with your <ConnectionMethodName method={inUse} />
                </p>
              ) : null}
            </Fragment>
          ) : item.kind === "stopped-on-quit" ? (
            <p
              key={index}
              className="flex items-center gap-2 text-[12.5px] leading-snug text-muted-foreground"
            >
              <CircleStopIcon aria-hidden className="size-3.5 flex-none" />
              Stopped when Dojo quit
            </p>
          ) : item.kind === "event" || item.kind === "date" ? (
            <Rule key={index} text={item.kind === "event" ? item.text : formatDay(item.at)} />
          ) : item.role === "learner" ? (
            <article
              key={index}
              data-slot="learner-message"
              className="ml-auto max-w-[85%] rounded-2xl bg-secondary px-3.5 py-2 whitespace-pre-wrap"
            >
              <MessageSegments segments={item.segments} />
            </article>
          ) : (
            <article key={index}>
              <Markdown>{item.text}</Markdown>
            </article>
          ),
        )}
      </div>
      <TurnIndicator turn={transcript.turn} />
      {transcript.queued.length > 0 ? (
        <ol aria-label="Queued messages" className="flex flex-col gap-3">
          {transcript.queued.map((message) => (
            <QueuedMessage
              key={message.id}
              message={message}
              {...(message.from === "learner" && onDeleteQueued !== undefined
                ? { onDelete: () => onDeleteQueued(message.id) }
                : {})}
            />
          ))}
        </ol>
      ) : null}
    </div>
  );
}

function Rule({ text }: { text: string }) {
  return (
    <div
      role="separator"
      aria-label={text}
      className="flex items-center gap-2.5 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border"
    >
      {text}
    </div>
  );
}
