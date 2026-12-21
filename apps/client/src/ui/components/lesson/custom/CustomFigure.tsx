import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { PlayIcon, RotateCwIcon } from "lucide-react";
import { useState } from "react";
import type { CustomBlock } from "../../../../domain/entities/lesson.entity";
import type { PassageSource } from "../../../../domain/value-objects/message.vo";
import { CustomBlockFrame } from "./CustomBlockFrame";

export type CustomFigureProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  block: CustomBlock;
  source: PassageSource;
  /** Saves the block's UI state; without it, as in a draft, nothing is saved. */
  onState?: ((value: CustomBlock["state"]) => void) | undefined;
};

/**
 * A `custom` block that only shows something: a plain card, captioned under it, with Reload while
 * the block isn't broken. It records no answer, so it stays live once the lesson is finished.
 */
export function CustomFigure({ src, block, source, onState }: CustomFigureProps) {
  const [loads, setLoads] = useState(0);
  const [broken, setBroken] = useState(false);
  return (
    <figure data-block-id={block.id} className="my-7 font-sans">
      <div className="rounded-(--radius) bg-card p-4 ring-1 ring-border">
        <CustomBlockFrame
          // The tutor's fix to a block loads at once, broken or not.
          key={`${loads}:${block.version}`}
          src={src}
          title={`Interactive: ${block.id}`}
          source={source}
          answer={null}
          state={block.state}
          onState={onState}
          onBrokenChange={setBroken}
        />
      </div>
      <figcaption
        data-slot="custom-figure"
        className="mt-2 flex items-center gap-2 text-[12.5px] text-muted-foreground"
      >
        <PlayIcon aria-hidden="true" className="size-3.5" />
        <span className="flex-1">Interactive figure</span>
        {broken ? null : (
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
        )}
      </figcaption>
    </figure>
  );
}
