import { cn } from "@dojo/ui/lib/utils";
import {
  ArrowLeftRightIcon,
  CircleCheckIcon,
  CompassIcon,
  HistoryIcon,
  type LucideIcon,
} from "lucide-react";
import { useId } from "react";
import type { LearningRecord, LearningRecordKind } from "@/domain/entities/learning-record.entity";
import { Markdown } from "@/ui/components/shared/Markdown";

export type LearningRecordCardProps = { record: LearningRecord };

/** One learning record: its kind, where it came from or what replaced it, its number and text. */
export function LearningRecordCard({ record }: LearningRecordCardProps) {
  const titleId = useId();
  if (record.kind === null) {
    return (
      <article className={CARD}>
        <div className="mb-1.5 flex justify-end">
          <RecordNumber number={record.number} />
        </div>
        <Markdown className="font-serif text-[15px] leading-normal">{record.raw}</Markdown>
      </article>
    );
  }
  const kind = KINDS[record.kind];
  const superseded = record.supersededBy !== null;
  const origin =
    record.supersededBy !== null
      ? `Superseded by ${recordNumber(record.supersededBy)}`
      : record.lesson !== null && record.kind !== "mission"
        ? `Lesson ${record.lesson}`
        : null;
  return (
    <article aria-labelledby={titleId} className={cn(CARD, superseded && "opacity-55")}>
      <div className="flex items-center gap-3">
        <span className={cn("inline-flex items-center gap-1.5 text-xs font-semibold", kind.color)}>
          <kind.icon aria-hidden="true" className="size-3.5" />
          {kind.label}
        </span>
        {origin === null ? null : (
          <span className="ml-auto text-xs text-muted-foreground">{origin}</span>
        )}
        <RecordNumber number={record.number} className={cn(origin === null && "ml-auto")} />
      </div>
      <h3 id={titleId} className="mt-1.5 mb-1 text-[15px] leading-[1.35] font-semibold">
        {superseded ? <s className="decoration-muted-foreground">{record.title}</s> : record.title}
      </h3>
      <Markdown className="font-serif text-[15px] leading-normal">{record.body}</Markdown>
    </article>
  );
}

/** How each kind of record reads, in the order the filter chips list them. */
export const KINDS: Readonly<
  Record<LearningRecordKind, { label: string; icon: LucideIcon; color: string }>
> = {
  understood: { label: "Understood", icon: CircleCheckIcon, color: "text-(--success-ink)" },
  corrected: { label: "Corrected", icon: ArrowLeftRightIcon, color: "text-(--warning-ink)" },
  prior: { label: "Already knew", icon: HistoryIcon, color: "text-muted-foreground" },
  mission: { label: "Mission changed", icon: CompassIcon, color: "text-primary" },
};

const CARD =
  "rounded-(--radius) bg-[color-mix(in_srgb,var(--primary)_5%,var(--background))] px-[18px] py-4 [&+&]:mt-2.5";

function RecordNumber({ number, className }: { number: number; className?: string }) {
  return (
    <span className={cn("text-xs font-semibold text-muted-foreground tabular-nums", className)}>
      {recordNumber(number)}
    </span>
  );
}

function recordNumber(number: number): string {
  return String(number).padStart(4, "0");
}
