import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { ChevronRightIcon, HistoryIcon } from "lucide-react";
import type { PreviousSession } from "../../../domain/entities/transcript.entity";

/** `messages` is null until that session's transcript loads. */
export type FoldRowProps = {
  previous: PreviousSession;
  messages: number | null;
  onOpen: () => void;
};

/** The previous session folded into one row, which opens its lesson with that conversation. */
export function FoldRow({ previous, messages, onOpen }: FoldRowProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            onClick={onOpen}
            className="flex w-full items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-left text-[13px] text-muted-foreground hover:bg-muted"
          />
        }
      >
        <HistoryIcon aria-hidden="true" className="size-4 flex-none" />
        <span className="min-w-0 flex-1 truncate">Lesson {previous.lesson} conversation</span>
        {messages === null ? null : (
          <>
            {/* The row's width parts the two on screen; a screen reader hears them as one name. */}
            <span className="sr-only"> · </span>
            <span className="text-xs">
              {messages} {messages === 1 ? "message" : "messages"}
            </span>
          </>
        )}
        <ChevronRightIcon aria-hidden="true" className="size-3.5 flex-none" />
      </TooltipTrigger>
      <TooltipContent>Open lesson {previous.lesson} and its conversation</TooltipContent>
    </Tooltip>
  );
}
