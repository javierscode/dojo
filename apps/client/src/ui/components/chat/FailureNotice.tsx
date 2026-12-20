import { Button } from "@dojo/ui/components/button";
import { CircleAlertIcon } from "lucide-react";
import type { TranscriptFailure } from "../../../domain/entities/transcript.entity";

export type FailureNoticeProps = {
  failure: TranscriptFailure;
  /** Null hides "Try again": the failure is behind the conversation, or Reconnect handles it. */
  onRetry: (() => void) | null;
};

/** Why the tutor's turn failed, in plain words, with "Try again" while it can be retried. */
export function FailureNotice({ failure, onRetry }: FailureNoticeProps) {
  return (
    <div className="rounded-xl bg-destructive/9 px-3.5 py-3 text-[13.5px]">
      <p className="m-0 flex items-center gap-2 font-semibold text-(--destructive-ink)">
        <CircleAlertIcon aria-hidden className="size-4 shrink-0" />
        {headline(failure)}
      </p>
      {onRetry === null ? null : (
        <Button type="button" variant="outline" className="mt-2.5" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

function headline({ failure, retryAt }: TranscriptFailure): string {
  switch (failure) {
    case "auth":
      return "Your tutor can't connect to Claude";
    case "usage-limit":
      return retryAt === null
        ? "You've hit your usage limit"
        : `You've hit your usage limit until ${clockTime(new Date(retryAt))}`;
    case "connection":
      return "Lost connection";
    case "crash":
      return "Your tutor stopped unexpectedly";
  }
}

// Built by hand, since a locale's format may use a dot or a 12-hour clock.
function clockTime(at: Date): string {
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${twoDigits(at.getHours())}:${twoDigits(at.getMinutes())}`;
}
