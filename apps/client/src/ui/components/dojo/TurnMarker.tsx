import type { Turn } from "@dojo/api-schema";

export type TurnMarkerProps = { turn: Turn };

/** A spinner while the tutor works, a dot when it is the learner's turn. */
export function TurnMarker({ turn }: TurnMarkerProps) {
  return turn === "tutor" ? (
    <span
      aria-hidden="true"
      data-slot="turn-marker"
      data-turn="tutor"
      className="size-2.5 flex-none animate-spin rounded-full border-[1.5px] border-current border-r-transparent motion-reduce:animate-none"
    />
  ) : (
    <span
      aria-hidden="true"
      data-slot="turn-marker"
      data-turn="learner"
      className="size-1.5 flex-none rounded-full bg-primary"
    />
  );
}
