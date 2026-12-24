import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import type { LearningRecord } from "../../../domain/entities/learning-record.entity";
import { LearningRecordCard } from "./LearningRecordCard";

export type LatestLearningRecordsProps = {
  dojoId: DojoId;
  /** Newest first. */
  records: ReadonlyArray<LearningRecord>;
};

/** The Overview's latest learning records still current, and "See all". */
export function LatestLearningRecords({ dojoId, records }: LatestLearningRecordsProps) {
  const titleId = useId();
  const current = records
    .filter((record) => record.kind === null || record.supersededBy === null)
    .slice(0, SHOWN);
  return (
    <section aria-labelledby={titleId}>
      <div className="mb-2 flex items-center justify-between">
        <h2 id={titleId} className="text-[13px] font-semibold">
          Latest learning records
        </h2>
        <Link
          to="/dojos/$dojoId/records/"
          params={{ dojoId }}
          className="text-xs font-medium text-primary hover:underline"
        >
          See all {records.length}
        </Link>
      </div>
      {current.map((record, index) => (
        <LearningRecordCard key={`${record.number}-${index}`} record={record} />
      ))}
    </section>
  );
}

const SHOWN = 3;
