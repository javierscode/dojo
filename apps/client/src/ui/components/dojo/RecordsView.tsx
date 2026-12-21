import { cn } from "@dojo/ui/lib/utils";
import { XIcon } from "lucide-react";
import { useState } from "react";
import type {
  LearningRecord,
  LearningRecordKind,
} from "../../../domain/entities/learning-record.entity";
import { KINDS, LearningRecordCard } from "./LearningRecordCard";
import { ViewPage } from "./ViewPage";

export type RecordsViewProps = {
  records: ReadonlyArray<LearningRecord>;
  /** Only the records this lesson added, with a chip that clears it. */
  lesson?: number | null;
  onClearLesson?: () => void;
};

type Filter = "all" | LearningRecordKind;

/** Every learning record as a card, newest first, filtered by kind and by lesson. */
export function RecordsView({ records: all, lesson = null, onClearLesson }: RecordsViewProps) {
  const [filter, setFilter] = useState<Filter>("all");
  const records =
    lesson === null
      ? all
      : all.filter((record) => record.kind !== null && record.lesson === lesson);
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
      {lesson === null ? null : (
        <button
          type="button"
          title="Show every lesson's records"
          onClick={onClearLesson}
          className="mb-3 inline-flex h-7 items-center gap-1.5 rounded-full border border-foreground bg-foreground px-2.5 text-[13px] text-background"
        >
          Lesson {lesson}
          <XIcon aria-hidden="true" className="size-3.5" />
        </button>
      )}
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
      {all.length === 0 ? (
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
