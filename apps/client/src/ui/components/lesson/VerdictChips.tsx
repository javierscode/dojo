import type { Verdict } from "@dojo/api-schema";
import { cn } from "@dojo/ui/lib/utils";
import { VERDICT_TONE } from "./verdict-tone";

export type VerdictChipsProps = {
  /** Each answer-holding block's verdict, in lesson order; `blank` for one left unanswered. */
  verdicts: ReadonlyArray<{ blockId: string; verdict: Verdict | "blank" }>;
  onSelect(blockId: string): void;
};

const ORDER = ["correct", "partial", "incorrect", "blank"] as const;

/** One chip per verdict with its count, which selects the first block with that verdict. */
export function VerdictChips({ verdicts, onSelect }: VerdictChipsProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {ORDER.flatMap((verdict) => {
        const blocks = verdicts.filter((candidate) => candidate.verdict === verdict);
        const first = blocks[0];
        if (first === undefined) return [];
        const { Icon, tone, label } = VERDICT_TONE[verdict];
        return [
          <button
            key={verdict}
            type="button"
            data-slot="verdict-chip"
            data-verdict={verdict}
            onClick={() => onSelect(first.blockId)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full bg-[color-mix(in_oklch,var(--tone)_12%,transparent)] px-2.5 text-[13px] font-medium text-(--ink) outline-none hover:bg-[color-mix(in_oklch,var(--tone)_18%,transparent)] focus-visible:ring-3 focus-visible:ring-ring/50",
              tone,
            )}
          >
            <Icon aria-hidden="true" className="size-3.5 text-(--tone)" />
            {blocks.length} {label.toLowerCase()}
          </button>,
        ];
      })}
    </div>
  );
}
