import type { Effort, ModelId } from "@dojo/api-schema";
import { PopoverTitle } from "@dojo/ui/components/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { cn } from "@dojo/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Model } from "../../../domain/entities/model.entity";

/** How each effort level reads: its segment, its name on the chip and tooltip, and what it is for. */
export const LEVELS: Readonly<Record<Effort, { segment: string; name: string; note: string }>> = {
  low: { segment: "Low", name: "Low", note: "Quick answers, less thinking" },
  medium: { segment: "Med", name: "Medium", note: "A good balance for chatting" },
  high: { segment: "High", name: "High", note: "Careful lessons and feedback" },
  xhigh: { segment: "X-High", name: "Extra high", note: "Harder topics, slower" },
  max: { segment: "Max", name: "Max", note: "The most thorough, the slowest" },
};

const DEFAULT_NOTE = "The model decides";

export type ModelChoice = { readonly model: ModelId; readonly effort: Effort | null };

export type ModelMenuProps = {
  models: ReadonlyArray<Model>;
  model: Model;
  effort: Effort | null;
  working: boolean;
  onChange: (choice: ModelChoice) => void;
};

/** The models, then the chosen model's effort as a row of segments; a pick leaves it open. */
export function ModelMenu({ models, model, effort, working, onChange }: ModelMenuProps) {
  // A level the new model lacks would be refused, so the pick falls back to Default.
  const pickModel = (next: Model) => {
    if (next.id === model.id) return;
    onChange({
      model: next.id,
      effort: effort !== null && next.efforts.includes(effort) ? effort : null,
    });
  };
  const pickEffort = (next: Effort | null) => {
    if (next !== effort) onChange({ model: model.id, effort: next });
  };
  const checkedRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    checkedRow.current?.scrollIntoView({ block: "nearest" });
  }, []);

  return (
    <>
      <PopoverTitle className="px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
        Claude
      </PopoverTitle>
      {/* About four and a half rows show, so the cut row tells the learner the list scrolls. */}
      <div role="radiogroup" aria-label="Model" className="max-h-54 overflow-y-auto">
        {models.map((offered) => {
          const checked = offered.id === model.id;
          return (
            <button
              key={offered.id}
              ref={checked ? checkedRow : undefined}
              type="button"
              role="radio"
              aria-checked={checked}
              onClick={() => pickModel(offered)}
              className="flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
            >
              <span className="flex-1">
                <span data-model-name className="block text-sm">
                  {offered.name}
                </span>
                <span data-model-description className="block text-xs text-muted-foreground">
                  {offered.description}
                </span>
              </span>
              {checked ? <CheckIcon className="mt-0.5 size-4" /> : null}
            </button>
          );
        })}
      </div>
      {model.efforts.length === 0 ? null : (
        <>
          <div className="my-1 h-px bg-border" />
          <div className="flex items-center justify-between px-2 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
            Effort
            <button
              type="button"
              onClick={() => pickEffort(null)}
              className={cn(
                "text-xs font-normal hover:text-foreground",
                effort === null && "text-foreground",
              )}
            >
              {effort === null ? "Default, the model decides" : "Reset to default"}
            </button>
          </div>
          <div
            role="radiogroup"
            aria-label="Effort"
            className="mx-1 mb-1 grid gap-0.5 rounded-lg bg-muted p-0.5"
            style={{ gridTemplateColumns: `repeat(${model.efforts.length}, minmax(0, 1fr))` }}
          >
            {model.efforts.map((level) => (
              <Tooltip key={level}>
                <TooltipTrigger
                  render={
                    <button
                      type="button"
                      role="radio"
                      aria-checked={level === effort}
                      onClick={() => pickEffort(level)}
                      className="h-[26px] rounded-md text-xs text-muted-foreground aria-checked:bg-card aria-checked:font-medium aria-checked:text-foreground aria-checked:shadow-sm aria-checked:ring-1 aria-checked:ring-border"
                    />
                  }
                >
                  {LEVELS[level].segment}
                </TooltipTrigger>
                <TooltipContent side="bottom">
                  {LEVELS[level].name}: {LEVELS[level].note}
                </TooltipContent>
              </Tooltip>
            ))}
          </div>
          <p className="px-2 pb-1 text-xs text-muted-foreground">
            {effort === null ? DEFAULT_NOTE : LEVELS[effort].note}
          </p>
        </>
      )}
      {working ? (
        <p className="mx-1 mt-1 mb-0.5 rounded-md bg-muted px-2 py-1.5 text-xs text-muted-foreground">
          Your tutor is working. A change applies from its next turn.
        </p>
      ) : null}
      <div className="my-1 h-px bg-border" />
      <p className="px-2 py-1.5 text-xs text-muted-foreground">More providers later</p>
    </>
  );
}
