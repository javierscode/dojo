import { Button } from "@dojo/ui/components/button";
import { CircleAlertIcon, RotateCwIcon, TextQuoteIcon } from "lucide-react";

export type BrokenBlockProps = {
  /** What went wrong, as the block or the lesson reported it. */
  error: string;
  onReload: () => void;
  onTellTutor: () => void;
};

/** What a `custom` block that didn't load shows in its place: the error, and two ways out. */
export function BrokenBlock({ error, onReload, onTellTutor }: BrokenBlockProps) {
  return (
    <div
      data-slot="broken-block"
      role="alert"
      className="rounded-[calc(var(--radius)-2px)] bg-[color-mix(in_oklch,var(--destructive)_8%,var(--background))] px-4 py-3.5 ring-1 ring-[color-mix(in_oklch,var(--destructive)_30%,var(--border))]"
    >
      <div
        data-slot="broken-block-title"
        className="flex items-center gap-2 text-sm font-semibold text-(--destructive-ink)"
      >
        <CircleAlertIcon aria-hidden="true" className="size-4" />
        This interactive block didn't load
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        The rest of the lesson is fine. The tutor can fix it if you tell it what happened.
      </p>
      <pre className="mt-2 font-mono text-xs/normal whitespace-pre-wrap text-muted-foreground">
        {error}
      </pre>
      <div className="mt-3 flex gap-2">
        <Button variant="outline" onClick={onReload}>
          <RotateCwIcon aria-hidden="true" className="size-3.5" />
          Reload
        </Button>
        <Button onClick={onTellTutor}>
          <TextQuoteIcon aria-hidden="true" className="size-3.5" />
          Tell your tutor
        </Button>
      </div>
    </div>
  );
}
