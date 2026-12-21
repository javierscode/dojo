import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { BookOpenIcon } from "lucide-react";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { OverviewTile } from "../dojo/OverviewTile";
import { TurnMarker } from "../dojo/TurnMarker";

export type ProposedLessonTileProps = { dojoId: DojoId; lesson: LessonSummary };

/** The Overview's lesson tile while the tutor's proposal waits for the learner in the chat. */
export function ProposedLessonTile({ dojoId, lesson }: ProposedLessonTileProps) {
  return (
    <OverviewTile
      title={
        <>
          <BookOpenIcon className="size-4" />
          Lesson {lesson.number}, proposed
        </>
      }
      aside={
        <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
          <TurnMarker turn="learner" />
          Waiting for your OK
        </span>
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
