import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useDojo } from "../application/queries/dojo/use-dojo.query";
import { useLearningRecords } from "../application/queries/files/use-learning-records.query";
import { useMission } from "../application/queries/files/use-mission.query";
import { useReferences } from "../application/queries/files/use-references.query";
import { useResources } from "../application/queries/files/use-resources.query";
import { LatestLearningRecords } from "../ui/components/dojo/LatestLearningRecords";
import { Overview } from "../ui/components/dojo/Overview";
import { ReferencesTile } from "../ui/components/dojo/ReferencesTile";
import { ResourcesTile } from "../ui/components/dojo/ResourcesTile";

export const Route = createFileRoute("/dojos/$dojoId/")({
  component: OverviewPage,
});

// The Dojo's layout shows the interview in its place until the mission is first saved.
function OverviewPage() {
  const { dojoId } = Route.useParams();
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null;
  const { data: dojo } = useDojo(id);
  const { data: mission } = useMission(id);
  const { data: resources } = useResources(id);
  const { data: records = [] } = useLearningRecords(id);
  const { data: references = [] } = useReferences(id);
  if (
    dojo === undefined ||
    dojo === null ||
    !dojo.missionSaved ||
    mission === undefined ||
    mission.kind === "missing"
  )
    return null;
  return (
    <Overview
      dojo={dojo}
      mission={mission}
      resources={
        resources === undefined || resources.kind === "missing" ? undefined : (
          <ResourcesTile dojoId={dojo.id} resources={resources} />
        )
      }
      references={
        references.length === 0 ? undefined : (
          <ReferencesTile dojoId={dojo.id} references={references} />
        )
      }
      learningRecords={
        records.length === 0 ? undefined : (
          <LatestLearningRecords dojoId={dojo.id} records={records} />
        )
      }
      learningRecordCount={records.length}
    />
  );
}
