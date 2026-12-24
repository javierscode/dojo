import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { BookOpenIcon } from "lucide-react";
import type { OutlinedLessonSummary } from "@/domain/entities/lesson-summary.entity";
import { OverviewTile } from "@/ui/components/dojo/OverviewTile";

export type PublishedLessonTileProps = { dojoId: DojoId; lesson: OutlinedLessonSummary };

/** The Overview's lesson tile once the lesson is published, leading to it. */
export function PublishedLessonTile({ dojoId, lesson }: PublishedLessonTileProps) {
  return (
    <OverviewTile
      title={
        <>
          <BookOpenIcon className="size-4" />
          Lesson {lesson.number}
        </>
      }
    >
      <p className="font-semibold">
        <Link
          to="/dojos/$dojoId/lessons/$number/"
          params={{ dojoId, number: String(lesson.number) }}
          className="hover:text-primary"
        >
          {lesson.title}
        </Link>
      </p>
      <p className="mt-1 font-serif text-[15px] text-muted-foreground">{lesson.objective}</p>
      <p className="mt-2 text-xs text-muted-foreground">{lesson.duration} min</p>
    </OverviewTile>
  );
}
