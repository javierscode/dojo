import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useReferences } from "../application/queries/files/use-references.query";
import { ReferencesView } from "../ui/components/dojo/ReferencesView";

export const Route = createFileRoute("/dojos/$dojoId/references/")({
  component: ReferencesPage,
});

function ReferencesPage() {
  const { dojoId } = Route.useParams();
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null;
  const { data: references } = useReferences(id);
  return id === null || references === undefined ? null : (
    <ReferencesView dojoId={id} references={references} />
  );
}
