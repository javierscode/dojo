import { BookOpenIcon, ClockIcon, TargetIcon } from "lucide-react";
import type { Lesson, LessonBlock } from "../../../domain/entities/lesson.entity";
import { ExternalLink } from "../shared/ExternalLink";
import { CodeBlock } from "./CodeBlock";
import { CustomBlockShell } from "./CustomBlockShell";
import { FreeformBlock } from "./FreeformBlock";
import { ProseBlock } from "./ProseBlock";
import { QuizBlock } from "./QuizBlock";

export type LessonArticleProps = { lesson: Lesson };

/** A published lesson: its title, objective and source, then its blocks in order. */
export function LessonArticle({ lesson }: LessonArticleProps) {
  const numbers = practiceNumbers(lesson.blocks);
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
      {lesson.blocks.map((block, index) => (
        // A lesson's blocks keep their order while it is open, so their place is their identity.
        <Block key={index} block={block} number={numbers[index] ?? null} />
      ))}
    </article>
  );
}

function Block({ block, number }: { block: LessonBlock; number: number | null }) {
  switch (block._tag) {
    case "Prose":
      return <ProseBlock block={block} />;
    case "Code":
      return <CodeBlock block={block} />;
    case "Quiz":
      return <QuizBlock block={block} number={number ?? 0} />;
    case "Freeform":
      return <FreeformBlock block={block} number={number ?? 0} />;
    case "Custom":
      return <CustomBlockShell block={block} number={number} />;
  }
}

// Quizzes, freeform blocks and custom blocks that record an answer are numbered 1, 2, 3… in order;
// the rest have no number.
function practiceNumbers(blocks: ReadonlyArray<LessonBlock>): ReadonlyArray<number | null> {
  let count = 0;
  return blocks.map((block) => {
    const practice =
      block._tag === "Quiz" ||
      block._tag === "Freeform" ||
      (block._tag === "Custom" && block.answer);
    if (!practice) return null;
    count += 1;
    return count;
  });
}
