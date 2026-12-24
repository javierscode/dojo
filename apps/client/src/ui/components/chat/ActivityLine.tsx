import { cn } from "@dojo/ui/lib/utils";
import { CircleCheckIcon } from "lucide-react";
import type { TranscriptActivity } from "../../../domain/entities/transcript.entity";

export type ActivityLineProps = { activity: TranscriptActivity };

/** A tool the tutor used, as one quiet line: a spinner while it runs, a check once it is done. */
export function ActivityLine({ activity }: ActivityLineProps) {
  return (
    <p
      role="status"
      data-status={activity.status}
      className={cn(
        // Consecutive lines sit close together, as one run of work.
        "flex items-center gap-2 text-[12.5px] leading-snug text-muted-foreground [[data-status]+&]:-mt-2.5",
        activity.status === "failed" && "opacity-60",
      )}
    >
      {activity.status === "running" ? (
        <span
          role="progressbar"
          aria-label="Working"
          className="size-2.5 flex-none animate-spin rounded-full border-[1.5px] border-current border-r-transparent motion-reduce:animate-none"
        />
      ) : activity.status === "done" ? (
        <CircleCheckIcon aria-hidden className="size-3.5 flex-none" />
      ) : (
        <span aria-hidden className="size-3.5 flex-none" />
      )}
      {activity.label}
    </p>
  );
}
