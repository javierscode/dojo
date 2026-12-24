import { DojoId } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useLearningRecords } from "../application/queries/files/use-learning-records.query";
import { RecordsView } from "../ui/components/dojo/RecordsView";

export const Route = createFileRoute("/dojos/$dojoId/records")({
  component: RecordsPage,
});

function RecordsPage() {
  const { dojoId } = Route.useParams();
  const { data: records } = useLearningRecords(Schema.is(DojoId)(dojoId) ? dojoId : null);
  return records === undefined ? null : <RecordsView records={records} />;
}
