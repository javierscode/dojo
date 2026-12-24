import { Button } from "@dojo/ui/components/button";
import { Kbd } from "@dojo/ui/components/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";
import { cn } from "@dojo/ui/lib/utils";
import { TurnMarker } from "../dojo/TurnMarker";
import { VerdictChips, type VerdictChipsProps } from "./VerdictChips";

export type ClosingSectionProps =
  | {
      stage: "studying";
      number: number;
      answered: number;
      /** How many blocks hold an answer. */
      total: number;
      /** The last finish failed, so the lesson is still open. */
      notFinished?: boolean | undefined;
      onFinish(): void;
    }
  | { stage: "reviewing" }
  | ({
      stage: "ready";
      /** The tutor still writes the learning records and its summary, so the next lesson waits. */
      tutorWorking: boolean;
      /** None while the next lesson is starting. */
      onNext?: (() => void) | undefined;
    } & VerdictChipsProps);

const CARD =
  "mt-10 rounded-(--radius) bg-card px-[22px] py-5 font-sans shadow-[0_0_0_1px_var(--border),0_1px_2px_rgb(0_0_0/0.04)]";

/**
 * Where a lesson ends: how much is answered and "I'm done", then how the review goes, then the
 * verdicts and "Next lesson".
 */
export function ClosingSection(props: ClosingSectionProps) {
  if (props.stage === "ready")
    return (
      <section data-slot="closing-section" className={CARD}>
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">Feedback is in</h2>
            {props.tutorWorking ? (
              <p className="mt-0.5 flex items-center gap-2 text-sm text-muted-foreground">
                <TurnMarker turn="tutor" />
                Your tutor is updating your learning records
              </p>
            ) : (
              <p className="mt-0.5 text-sm text-muted-foreground">
                Your tutor also summed it up in the chat.
              </p>
            )}
          </div>
          <Button
            disabled={props.tutorWorking || props.onNext === undefined}
            onClick={props.onNext}
          >
            Next lesson
          </Button>
        </div>
        <div className="mt-4">
          <VerdictChips verdicts={props.verdicts} onSelect={props.onSelect} />
        </div>
      </section>
    );
  return (
    <section data-slot="closing-section" className={cn(CARD, "flex items-center gap-4")}>
      {props.stage === "studying" ? (
        <>
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold">End of lesson {props.number}</h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {props.answered} of {props.total} answered. Finishing freezes your answers and sends
              them to your tutor.
            </p>
            {props.notFinished === true ? (
              <p role="alert" className="mt-1 text-sm font-medium text-(--destructive-ink)">
                The lesson couldn't be finished. Try again.
              </p>
            ) : null}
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
