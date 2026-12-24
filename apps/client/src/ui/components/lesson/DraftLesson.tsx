import type { LessonDraft } from "../../../domain/entities/lesson-draft.entity";
import { TurnMarker } from "../dojo/TurnMarker";
import { LessonBlocks } from "./LessonBlocks";

export type DraftLessonProps = { draft: LessonDraft };

/** A lesson as the tutor writes it: each block once written whole, none answerable yet. */
export function DraftLesson({ draft }: DraftLessonProps) {
  return (
    <article className="mx-auto max-w-[calc(68ch+152px)] px-19 pt-4 pb-32">
      <header className="mb-10">
        <p className="mb-2 text-sm text-muted-foreground">Lesson {draft.number}</p>
        <h1 className="text-[30px] leading-tight font-bold tracking-tight">{draft.title}</h1>
      </header>
      <LessonBlocks blocks={draft.blocks} drafting />
      <p className="mt-5 flex items-center gap-2 text-[13px] text-muted-foreground">
        <TurnMarker turn="tutor" />
        Your tutor is writing. You can answer once it is published.
      </p>
    </article>
  );
}
