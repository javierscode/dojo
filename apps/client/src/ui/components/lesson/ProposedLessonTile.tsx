import type { DojoId } from "@dojo/api-schema";
import { Link } from "@tanstack/react-router";
import { BookOpenIcon } from "lucide-react";
import { useDraft } from "@/application/queries/lesson/use-draft.query";
import type { OutlinedLessonSummary } from "@/domain/entities/lesson-summary.entity";
import { OverviewTile } from "@/ui/components/dojo/OverviewTile";
import { TurnMarker } from "@/ui/components/dojo/TurnMarker";

export type ProposedLessonTileProps = { dojoId: DojoId; lesson: OutlinedLessonSummary };

/**
 * The Overview's lesson tile while the tutor's proposal waits for the learner in the chat, or
 * while the tutor writes it.
 */
export function ProposedLessonTile({ dojoId, lesson }: ProposedLessonTileProps) {
  const { data: draft } = useDraft(dojoId, lesson.number);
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
          {draft == null ? (
            <>
              <TurnMarker turn="learner" />
              Waiting for your OK
            </>
          ) : (
            <>
              <TurnMarker turn="tutor" />
              Your tutor is writing
            </>
          )}
        </span>
      }
    >
      <p className="font-semibold">
        <Link
          to="/dojos/$dojoId/lessons/$number/"
          params={{ dojoId, number: String(lesson.number) }}
          className="hover:text-primary"
        >
          {draft == null ? lesson.title : draft.title}
        </Link>
      </p>
      <p className="mt-1 font-serif text-[15px] text-muted-foreground">{lesson.objective}</p>
      <p className="mt-2 text-xs text-muted-foreground">{lesson.duration} min</p>
    </OverviewTile>
  );
}
