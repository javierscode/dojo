import type { Turn } from "@dojo/api-schema";

export type TurnIndicatorProps = { turn: Turn };

/** A spinner at the foot of the thread while the tutor works. */
export function TurnIndicator({ turn }: TurnIndicatorProps) {
  if (turn === "learner") return null;
  return (
    <span
      role="progressbar"
      aria-label="Tutor is working"
      className="size-3.5 animate-spin rounded-full border-[1.5px] border-muted-foreground border-r-transparent motion-reduce:animate-none"
    />
  );
}
