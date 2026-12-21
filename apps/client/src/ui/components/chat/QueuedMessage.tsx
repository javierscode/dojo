import { lessonFinishedText } from "@dojo/api-schema";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { XIcon } from "lucide-react";
import type { QueuedMessage as Queued } from "../../../domain/entities/transcript.entity";
import { MessageSegments } from "./MessageSegments";

export type QueuedMessageProps = { message: Queued; onDelete?: () => void };

/**
 * A message waiting for the tutor's turn to end: a muted bubble, which offers Delete only with
 * `onDelete`. The app's message that a lesson finished shows as the event it marks.
 */
export function QueuedMessage({ message, onDelete }: QueuedMessageProps) {
  return (
    <li className="ml-auto flex max-w-[85%] flex-col items-end gap-1">
      <article className="rounded-2xl border border-dashed border-input px-3.5 py-2 whitespace-pre-wrap text-muted-foreground">
        {message.lessonFinished === null ? (
          <MessageSegments segments={message.segments} />
        ) : (
          lessonFinishedText(message.lessonFinished)
        )}
      </article>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <span>Queued</span>
        {onDelete === undefined ? null : (
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  aria-label="Delete"
                  onClick={onDelete}
                  className="grid size-5 place-items-center rounded-md hover:bg-accent hover:text-foreground"
                />
              }
            >
              <XIcon className="size-3.5" />
            </TooltipTrigger>
            <TooltipContent side="bottom">Delete</TooltipContent>
          </Tooltip>
        )}
      </span>
    </li>
  );
}
