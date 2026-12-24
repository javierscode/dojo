import type { Verdict } from "@dojo/api-schema";
import { cn } from "@dojo/ui/lib/utils";
import { TurnMarker } from "@/ui/components/dojo/TurnMarker";
import { Markdown } from "@/ui/components/shared/Markdown";
import { VERDICT_TONE } from "./verdict-tone";

export type BlockFooterProps =
  | { status: "waiting" }
  | { status: "blank" }
  | { status: Verdict; comment: string };

const STRIP =
  "-mx-[22px] mt-[18px] -mb-5 flex gap-2.5 rounded-b-(--radius) px-[22px] pt-3 pb-3.5 text-sm leading-normal";

const QUIET = "bg-[color-mix(in_oklch,var(--foreground)_4%,transparent)] text-muted-foreground";

/** A strip across the bottom of an answer-holding block, saying where its review stands. */
export function BlockFooter(props: BlockFooterProps) {
  if (props.status === "waiting")
    return (
      <div
        data-slot="block-footer"
        data-status="waiting"
        className={cn(STRIP, QUIET, "items-center")}
      >
        <TurnMarker turn="tutor" />
        <span>Waiting for your tutor's feedback</span>
      </div>
    );
  const { Icon, tone, label } = VERDICT_TONE[props.status];
  return (
    <div
      data-slot="block-footer"
      data-status={props.status}
      className={cn(
        STRIP,
        "items-start",
        tone,
        props.status === "blank" ? QUIET : "bg-[color-mix(in_oklch,var(--tone)_11%,transparent)]",
      )}
    >
      <Icon aria-hidden="true" className="mt-px size-[18px] flex-none text-(--tone)" />
      {props.status === "blank" ? (
        <span>
          <strong className="font-semibold text-(--ink)">Not answered.</strong> Your tutor takes it
          up in a later lesson.
        </span>
      ) : (
        <span>
          <strong className="font-semibold text-(--ink)">{label}.</strong>{" "}
          <Markdown inline>{props.comment}</Markdown>
        </span>
      )}
    </div>
  );
}
