import type { DojoId } from "@dojo/api-schema";
import type { LessonDraft } from "@/domain/entities/lesson-draft.entity";
import { TurnMarker } from "@/ui/components/dojo/TurnMarker";
import { LessonBlocks } from "./LessonBlocks";

export type DraftLessonProps = { dojoId: DojoId; draft: LessonDraft };

/** A lesson as the tutor writes it: each block once written whole, none answerable yet. */
export function DraftLesson({ dojoId, draft }: DraftLessonProps) {
  return (
    <article className="mx-auto max-w-[calc(68ch+152px)] px-19 pt-4 pb-32">
      <header className="mb-10">
        <p className="mb-2 text-sm text-muted-foreground">Lesson {draft.number}</p>
        <h1 className="text-[30px] leading-tight font-bold tracking-tight">{draft.title}</h1>
      </header>
      <LessonBlocks dojoId={dojoId} lesson={draft.number} blocks={draft.blocks} drafting />
      <p className="mt-5 flex items-center gap-2 text-[13px] text-muted-foreground">
        <TurnMarker turn="tutor" />
        Your tutor is writing. You can answer once it is published.
      </p>
    </article>
  );
}
