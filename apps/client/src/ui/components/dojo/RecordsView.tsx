import { cn } from "@dojo/ui/lib/utils";
import { useState } from "react";
import type {
  LearningRecord,
  LearningRecordKind,
} from "../../../domain/entities/learning-record.entity";
import { KINDS, LearningRecordCard } from "./LearningRecordCard";
import { ViewPage } from "./ViewPage";

export type RecordsViewProps = { records: ReadonlyArray<LearningRecord> };

type Filter = "all" | LearningRecordKind;

/** Every learning record as a card, newest first, filtered by kind. */
export function RecordsView({ records }: RecordsViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const shown = filter === "all" ? records : records.filter((record) => record.kind === filter);
  const chips: ReadonlyArray<readonly [Filter, string]> = [
    ["all", `All ${records.length}`],
    ...Object.entries(KINDS).map(([kind, { label }]): readonly [Filter, string] => [
      kind as LearningRecordKind,
      `${label} ${records.filter((record) => record.kind === kind).length}`,
    ]),
  ];
  return (
    <ViewPage
      title="Learning records"
      subheading="What your tutor has seen you learn, already know or get wrong. It decides what comes next."
      what="your learning records"
    >
      <div role="group" aria-label="Filter by kind" className="mb-5 flex flex-wrap gap-2">
        {chips.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={cn(
              "h-7 rounded-full border px-2.5 text-[13px]",
              filter === id ? "border-foreground bg-foreground text-background" : "bg-background",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {records.length === 0 ? (
        <p className="text-sm text-muted-foreground">Your tutor hasn't written any records yet.</p>
      ) : (
        <div>
          {shown.map((record, index) => (
            <LearningRecordCard key={`${record.number}-${index}`} record={record} />
          ))}
        </div>
      )}
    </ViewPage>
  );
}
