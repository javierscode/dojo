import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useDojo } from "../application/queries/dojo/use-dojo.query";
import { useMission } from "../application/queries/files/use-mission.query";
import { useResources } from "../application/queries/files/use-resources.query";
import { Overview } from "../ui/components/dojo/Overview";
import { ResourcesTile } from "../ui/components/dojo/ResourcesTile";

export const Route = createFileRoute("/dojos/$dojoId/")({
  component: OverviewPage,
});

// The Dojo's layout shows the interview in its place until the mission is valid.
function OverviewPage() {
  const { dojoId } = Route.useParams();
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null;
  const { data: dojo } = useDojo(id);
  const { data: mission } = useMission(id);
  const { data: resources } = useResources(id);
  if (dojo === undefined || dojo === null || mission?.kind !== "valid") return null;
  return (
    <Overview
      dojo={dojo}
      mission={mission}
      resources={
        resources === undefined || resources.kind === "missing" ? undefined : (
          <ResourcesTile dojoId={dojo.id} resources={resources} />
        )
      }
    />
  );
}
