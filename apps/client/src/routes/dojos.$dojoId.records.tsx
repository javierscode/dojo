import { DojoId, LessonNumber } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useLearningRecords } from "../application/queries/files/use-learning-records.query";
import { RecordsView } from "../ui/components/dojo/RecordsView";

export type RecordsSearch = { readonly lesson?: LessonNumber };

export const Route = createFileRoute("/dojos/$dojoId/records")({
  // A lesson that isn't one filters nothing.
  validateSearch: (search: Record<string, unknown>): RecordsSearch => {
    const lesson = Number(search["lesson"]);
    return Schema.is(LessonNumber)(lesson) ? { lesson } : {};
  },
  component: RecordsPage,
});

function RecordsPage() {
  const { dojoId } = Route.useParams();
  const { lesson } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: records } = useLearningRecords(Schema.is(DojoId)(dojoId) ? dojoId : null);
  return records === undefined ? null : (
    <RecordsView
      records={records}
      lesson={lesson ?? null}
      onClearLesson={() => void navigate({ search: {} })}
    />
  );
}
