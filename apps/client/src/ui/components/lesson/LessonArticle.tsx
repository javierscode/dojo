import { BookOpenIcon, ClockIcon, TargetIcon } from "lucide-react";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import { ExternalLink } from "../shared/ExternalLink";
import { LessonBlocks } from "./LessonBlocks";

export type LessonArticleProps = { lesson: Lesson };

/** A published lesson: its title, objective and source, then its blocks in order. */
export function LessonArticle({ lesson }: LessonArticleProps) {
  return (
    <article className="mx-auto max-w-[calc(68ch+152px)] px-19 pt-4 pb-32">
      <header className="mb-10">
        <h1 className="mb-3 text-[30px] leading-tight font-bold tracking-tight">{lesson.title}</h1>
        <p className="mb-4 flex items-start gap-2 font-serif text-lg text-muted-foreground">
          <TargetIcon aria-hidden="true" className="mt-1.5 size-4 flex-none" />
          <span>{lesson.objective}</span>
        </p>
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-muted-foreground">
            <ClockIcon aria-hidden="true" className="size-3.5" />
            {lesson.duration} min
          </span>
          <ExternalLink
            href={lesson.primarySource.url}
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 hover:bg-accent"
          >
            <BookOpenIcon aria-hidden="true" className="size-3.5" />
            {lesson.primarySource.title}
          </ExternalLink>
        </div>
      </header>
      <LessonBlocks blocks={lesson.blocks} />
    </article>
  );
}
