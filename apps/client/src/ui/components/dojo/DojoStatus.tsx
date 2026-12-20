import type { Phase, Turn } from "@dojo/api-schema";
import { cn } from "@dojo/ui/lib/utils";
import { TurnMarker } from "./TurnMarker";

export type DojoStatusProps = { phase: Phase; turn: Turn };

/** The phase as a chip, then whose turn it is. */
export function DojoStatus({ phase, turn }: DojoStatusProps) {
  return (
    <span className="inline-flex items-center gap-2 text-xs">
      <span className="rounded-full border px-2 py-0.5 font-medium">{PHASE_NAMES[phase]}</span>
      <span
        className={cn(
          "inline-flex items-center gap-1.5",
          turn === "tutor" ? "text-muted-foreground" : "font-medium text-primary",
        )}
      >
        <TurnMarker turn={turn} />
        {turn === "tutor" ? "Tutor is working" : "Your turn"}
      </span>
    </span>
  );
}

export const PHASE_NAMES: Record<Phase, string> = {
  planning: "Planning",
  studying: "Studying",
  reviewing: "Reviewing",
  ready: "Ready",
};
