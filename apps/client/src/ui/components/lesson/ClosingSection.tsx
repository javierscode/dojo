import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { TurnMarker } from "../dojo/TurnMarker";

export type ClosingSectionProps =
  | {
      stage: "studying";
      number: number;
      answered: number;
      /** How many blocks hold an answer. */
      total: number;
      onFinish(): void;
    }
  | { stage: "reviewing" };

/** Where a lesson ends: how much is answered and "I'm done", then how the review goes. */
export function ClosingSection(props: ClosingSectionProps) {
  return (
    <section
      data-slot="closing-section"
      className="mt-10 flex items-center gap-4 rounded-(--radius) bg-card px-[22px] py-5 font-sans shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)]"
    >
      {props.stage === "studying" ? (
        <>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">End of lesson {props.number}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {props.answered} of {props.total} answered. Finishing freezes your answers and sends
              them to your tutor.
            </p>
          </div>
          <Tooltip>
            <TooltipTrigger render={<Button onClick={props.onFinish} />}>
              I'm done
              <Kbd aria-hidden="true" className="bg-primary-foreground/20 text-inherit">
                ⌘↵
              </Kbd>
            </TooltipTrigger>
            <TooltipContent side="top">Finish the lesson (⌘↵)</TooltipContent>
          </Tooltip>
        </>
      ) : (
        <>
          <span className="text-primary">
            <TurnMarker turn="tutor" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">Your tutor is reviewing your answers</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Feedback appears under each block.
            </p>
          </div>
        </>
      )}
    </section>
  );
}
