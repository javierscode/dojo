import { DojoId, LessonNumber } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useLesson } from "../application/queries/lesson/use-lesson.query";
import { useLessons } from "../application/queries/lesson/use-lessons.query";
import { BeingAgreed } from "../ui/components/lesson/BeingAgreed";
import { LessonArticle } from "../ui/components/lesson/LessonArticle";
import { LessonPending } from "../ui/components/lesson/LessonPending";

export const Route = createFileRoute("/dojos/$dojoId/lessons/$number")({
  component: LessonPage,
});

function LessonPage() {
  const params = Route.useParams();
  const dojoId = Schema.is(DojoId)(params.dojoId) ? params.dojoId : null;
  const number = Number(params.number);
  const valid = Schema.is(LessonNumber)(number);
  const { data: lessons } = useLessons(dojoId);
  const summary = valid ? lessons?.find((candidate) => candidate.number === number) : undefined;
  const published = summary?.status === "published";
  const { data: lesson } = useLesson(dojoId, valid && published ? number : null);
  if (!valid)
    return (
      <p className="grid h-full place-items-center text-sm text-muted-foreground">
        This lesson doesn't exist.
      </p>
    );
  if (lessons === undefined) return null;
  if (summary === undefined)
    return (
      <LessonPending
        number={number}
        heading="Not proposed yet"
        note="Your tutor proposes each lesson in the chat."
      />
    );
  if (!published) return <BeingAgreed lesson={summary} />;
  return lesson === undefined ? null : <LessonArticle lesson={lesson} />;
}
