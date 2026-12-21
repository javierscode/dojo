import { DojoId, LessonNumber } from "@dojo/api-schema";
import { createFileRoute } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { useDraft } from "../application/queries/lesson/use-draft.query";
import { useLesson } from "../application/queries/lesson/use-lesson.query";
import { useLessons } from "../application/queries/lesson/use-lessons.query";
import { BeingAgreed } from "../ui/components/lesson/BeingAgreed";
import { DraftLesson } from "../ui/components/lesson/DraftLesson";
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
  const { data: lesson, isError } = useLesson(dojoId, valid && published ? number : null);
  const { data: draft } = useDraft(dojoId, valid ? number : null);
  if (!valid)
    return (
      <p className="grid h-full place-items-center text-sm text-muted-foreground">
        This lesson doesn't exist.
      </p>
    );
  if (lessons === undefined) return null;
  // The draft stays until the published lesson has loaded, so publishing never flashes back.
  if (published && lesson !== undefined && dojoId !== null)
    // Another lesson's answers being typed are not this one's, so it mounts afresh.
    return (
      <LessonArticle
        key={`${dojoId}/${lesson.number}`}
        dojoId={dojoId}
        lesson={lesson}
        closed={lesson.finished && lessons.some((later) => later.number > lesson.number)}
      />
    );
  // main parses the file on every read, so an edit after publishing can break it.
  if (published && isError)
    return (
      <p className="grid h-full place-items-center text-sm text-muted-foreground">
        This lesson's file can't be read. Ask your tutor to fix it and publish it again.
      </p>
    );
  if (draft != null) return <DraftLesson draft={draft} />;
  if (published) return null;
  if (summary === undefined)
    return (
      <LessonPending
        number={number}
        heading="Not proposed yet"
        note="Your tutor proposes each lesson in the chat."
      />
    );
  return <BeingAgreed lesson={summary} />;
}
