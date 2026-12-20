import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useDojo } from "../application/queries/dojo/use-dojo.query";
import { Interview } from "../ui/components/dojo/Interview";

export const Route = createFileRoute("/dojos/$dojoId/")({
  component: InterviewPage,
});

function InterviewPage() {
  const { dojoId } = Route.useParams();
  const { data: dojo } = useDojo(Schema.is(DojoId)(dojoId) ? dojoId : null);
  return dojo === undefined || dojo === null ? null : <Interview dojo={dojo} />;
}
