import { Tooltip, TooltipContent, TooltipTrigger } from "@dojo/ui/components/tooltip";

export type SwitcherBadgeProps = { waiting: number };

/** The switcher's corner badge: how many other Dojos wait on the learner; nothing when none do. */
export function SwitcherBadge({ waiting }: SwitcherBadgeProps) {
  if (waiting === 0) return null;
  const label =
    waiting === 1
      ? "1 other Dojo is waiting for you"
      : `${waiting} other Dojos are waiting for you`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            role="status"
            aria-label={label}
            className="absolute top-px right-[5px] grid h-[18px] min-w-[18px] place-items-center rounded-full bg-primary px-[5px] text-[11px] font-[650] text-primary-foreground tabular-nums shadow-[0_0_0_2px_var(--sidebar)]"
          />
        }
      >
        {waiting}
      </TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}
