import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useMission } from "../application/queries/files/use-mission.query";
import { MissionView } from "../ui/components/dojo/MissionView";

export const Route = createFileRoute("/dojos/$dojoId/mission")({
  component: MissionPage,
});

function MissionPage() {
  const { dojoId } = Route.useParams();
  const { data: mission } = useMission(Schema.is(DojoId)(dojoId) ? dojoId : null);
  return mission === undefined ? null : <MissionView mission={mission} />;
}
