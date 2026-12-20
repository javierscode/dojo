import type { Effort, ModelId } from "@dojo/api-schema";
import { Popover, PopoverContent, PopoverTrigger } from "@dojo/ui/components/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { ChevronDownIcon } from "lucide-react";
import type { Model } from "../../../domain/entities/model.entity";
import { LEVELS, type ModelChoice, ModelMenu } from "./ModelMenu";

export type ModelChipProps = {
  /** Claude's models, in its order; the chip shows nothing without them. */
  models: ReadonlyArray<Model>;
  /** Null, or a model Claude no longer lists, shows the first model. */
  model: ModelId | null;
  effort: Effort | null;
  /** True while the tutor works, when a change waits for its next turn. */
  working: boolean;
  onChange: (choice: ModelChoice) => void;
};

/** The composer's chip naming the model and its effort, which opens the menu to change them. */
export function ModelChip({ models, model, effort, working, onChange }: ModelChipProps) {
  const shown = models.find((offered) => offered.id === model) ?? models[0];
  if (shown === undefined) return null;
  const level = effort === null ? null : LEVELS[effort].name;
  return (
    <Popover>
      <Tooltip>
        <TooltipTrigger
          render={
            <PopoverTrigger
              aria-label={level === null ? shown.name : `${shown.name} ${level}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground"
            />
          }
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-[#D97757]" />
          {shown.name}
          {level === null ? null : <span className="text-muted-foreground/80">{level}</span>}
          <ChevronDownIcon className="size-3" />
        </TooltipTrigger>
        <TooltipContent side="bottom">Change model and effort</TooltipContent>
      </Tooltip>
      <PopoverContent side="top" align="start" className="w-72 gap-0 p-1">
        <ModelMenu
          models={models}
          model={shown}
          effort={effort}
          working={working}
          onChange={onChange}
        />
      </PopoverContent>
    </Popover>
  );
}
