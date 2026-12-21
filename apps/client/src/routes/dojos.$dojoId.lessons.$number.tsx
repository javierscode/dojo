import { DojoId, LessonNumber } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useLessons } from "../application/queries/lesson/use-lessons.query";
import { BeingAgreed } from "../ui/components/lesson/BeingAgreed";
import { LessonPending } from "../ui/components/lesson/LessonPending";

export const Route = createFileRoute("/dojos/$dojoId/lessons/$number")({
  component: LessonPage,
});

function LessonPage() {
  const params = Route.useParams();
  const dojoId = Schema.is(DojoId)(params.dojoId) ? params.dojoId : null;
  const number = Number(params.number);
  const { data: lessons } = useLessons(dojoId);
  if (!Schema.is(LessonNumber)(number))
    return (
      <p className="grid h-full place-items-center text-sm text-muted-foreground">
        This lesson doesn't exist.
      </p>
    );
  if (lessons === undefined) return null;
  const lesson = lessons.find((candidate) => candidate.number === number);
  return lesson === undefined ? (
    <LessonPending
      number={number}
      heading="Not proposed yet"
      note="Your tutor proposes each lesson in the chat."
    />
  ) : (
    <BeingAgreed lesson={lesson} />
  );
}
