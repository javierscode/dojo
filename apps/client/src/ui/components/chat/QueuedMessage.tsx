import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { XIcon } from "lucide-react";
import type { QueuedMessage as Queued } from "../../../domain/entities/transcript.entity";

export type QueuedMessageProps = { message: Queued; onDelete: () => void };

/** A message waiting for the tutor's turn to end: a muted bubble the learner can still delete. */
export function QueuedMessage({ message, onDelete }: QueuedMessageProps) {
  return (
    <li className="ml-auto flex max-w-[85%] flex-col items-end gap-1">
      <article className="rounded-2xl border border-dashed border-input px-3.5 py-2 whitespace-pre-wrap text-muted-foreground">
        {message.text}
      </article>
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        <span>Queued</span>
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
      </span>
    </li>
  );
}
