import { BookOpenIcon } from "lucide-react";
import { useId } from "react";
import type { LessonSummary } from "@/domain/entities/lesson-summary.entity";
import { TurnMarker } from "@/ui/components/dojo/TurnMarker";
import { LessonPending } from "./LessonPending";

export type BeingAgreedProps = { lesson: LessonSummary };

/**
 * A lesson's page while the learner agrees or changes it in the chat, with the tutor's proposal
 * once it makes one.
 */
export function BeingAgreed({ lesson }: BeingAgreedProps) {
  const proposedId = useId();
  return (
    <LessonPending
      number={lesson.number}
      heading="Being agreed"
      note="Your tutor proposes it from your learning records. Agree or change it in the chat."
    >
      {lesson.status === "agreeing" ? null : (
        <section
          aria-labelledby={proposedId}
          className="mb-4 rounded-(--radius) bg-[color-mix(in_srgb,var(--primary)_5%,var(--background))] px-5 py-[18px]"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2
              id={proposedId}
              className="flex items-center gap-2 text-sm font-semibold text-primary"
            >
              <BookOpenIcon aria-hidden="true" className="size-4" />
              Proposed
            </h2>
            <span className="flex items-center gap-1.5 text-xs font-medium text-primary">
              <TurnMarker turn="learner" />
              Waiting for your OK
            </span>
          </div>
          <p className="text-xl font-semibold">{lesson.title}</p>
          <p className="mt-1 font-serif text-base">{lesson.objective}</p>
          <p className="mt-3 text-sm text-muted-foreground">{lesson.duration} min</p>
          {lesson.warmup === null ? null : (
            <p className="mt-1 text-sm text-muted-foreground">Warm-up: {lesson.warmup}</p>
          )}
        </section>
      )}
    </LessonPending>
  );
}
