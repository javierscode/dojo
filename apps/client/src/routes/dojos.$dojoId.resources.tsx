import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useResources } from "../application/queries/files/use-resources.query";
import { ResourcesView } from "../ui/components/dojo/ResourcesView";

export const Route = createFileRoute("/dojos/$dojoId/resources")({
  component: ResourcesPage,
});

function ResourcesPage() {
  const { dojoId } = Route.useParams();
  const { data: resources } = useResources(Schema.is(DojoId)(dojoId) ? dojoId : null);
  return resources === undefined ? null : <ResourcesView resources={resources} />;
}
