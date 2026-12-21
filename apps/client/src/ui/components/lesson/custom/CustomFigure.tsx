import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { PlayIcon, RotateCwIcon } from "lucide-react";
import { useState } from "react";
import type { PassageSource } from "../../../../domain/value-objects/message.vo";
import { CustomBlockFrame } from "./CustomBlockFrame";

export type CustomFigureProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  blockId: string;
  source: PassageSource;
};

/** A `custom` block that only shows something: a plain card, captioned under it, with Reload. */
export function CustomFigure({ src, blockId, source }: CustomFigureProps) {
  const [loads, setLoads] = useState(0);
  return (
    <figure className="my-7 font-sans">
      <div className="rounded-(--radius) bg-card p-4 ring-1 ring-border">
        <CustomBlockFrame key={loads} src={src} title={`Interactive: ${blockId}`} source={source} />
      </div>
      <figcaption
        data-slot="custom-figure"
        className="mt-2 flex items-center gap-2 text-[12.5px] text-muted-foreground"
      >
        <PlayIcon aria-hidden="true" className="size-3.5" />
        <span className="flex-1">Interactive figure</span>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Reload"
                className="rounded p-1 hover:bg-accent hover:text-foreground"
                onClick={() => setLoads((count) => count + 1)}
              />
            }
          >
            <RotateCwIcon className="size-4" />
          </TooltipTrigger>
          <TooltipContent side="bottom">Reload</TooltipContent>
        </Tooltip>
      </figcaption>
    </figure>
  );
}
