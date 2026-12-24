import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { TextQuoteIcon } from "lucide-react";
import {
  type PassageSegment,
  sourceLabel,
  tokenLabel,
} from "../../../domain/value-objects/message.vo";

export type PassageTokenProps = { passage: PassageSegment };

/** A quoted passage, showing its start; hovering it names its source and shows it whole. */
export function PassageToken({ passage }: PassageTokenProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            data-slot="passage-token"
            className="inline-flex max-w-full items-center gap-1 rounded-md bg-[color-mix(in_oklch,var(--primary)_13%,transparent)] px-1.5 align-baseline text-[12.5px] leading-[1.6] whitespace-nowrap text-foreground"
          />
        }
      >
        <TextQuoteIcon aria-hidden="true" className="size-3 flex-none text-primary" />
        <span className="truncate">{tokenLabel(passage)}</span>
      </TooltipTrigger>
      <TooltipContent side="top">
        <div className="max-h-64 overflow-y-auto whitespace-pre-wrap">{`${sourceLabel(passage.source)}: ${passage.text}`}</div>
      </TooltipContent>
    </Tooltip>
  );
}
