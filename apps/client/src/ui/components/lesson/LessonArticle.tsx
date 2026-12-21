import type { DojoId } from "@dojo/api-schema";
import { BookOpenIcon, ClockIcon, TargetIcon } from "lucide-react";
import { useEffect } from "react";
import { useAnswerBlock } from "../../../application/mutations/lesson/use-answer-block.mutation";
import { useAnswerQuiz } from "../../../application/mutations/lesson/use-answer-quiz.mutation";
import { useRevealSolution } from "../../../application/mutations/lesson/use-reveal-solution.mutation";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import { ExternalLink } from "../shared/ExternalLink";
import { LessonBlocks } from "./LessonBlocks";

export type LessonArticleProps = { dojoId: DojoId; lesson: Lesson };

/**
 * A published lesson: its title, objective and source, then its blocks in order, answerable until
 * the learner finishes it.
 */
export function LessonArticle({ dojoId, lesson }: LessonArticleProps) {
  const answerQuiz = useAnswerQuiz();
  const pick = lesson.finished
    ? undefined
    : (blockId: string, option: number) => {
        // One pick at a time: which options are left depends on main's correction of the last.
        if (!answerQuiz.isPending)
          answerQuiz.mutate({ dojoId, number: lesson.number, blockId, option });
      };
  const answerBlock = useAnswerBlock();
  const revealSolution = useRevealSolution();
  const answer = lesson.finished
    ? undefined
    : (blockId: string, text: string) =>
        answerBlock.mutate({ dojoId, number: lesson.number, blockId, text });
  const reveal = lesson.finished
    ? undefined
    : (blockId: string) => revealSolution.mutate({ dojoId, number: lesson.number, blockId });
  useQuizKeys(lesson, pick);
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
      <LessonBlocks blocks={lesson.blocks} onPick={pick} onAnswer={answer} onReveal={reveal} />
    </article>
  );
}

// 1 to 9 pick that option of the first quiz still open, unless the learner is typing.
function useQuizKeys(
  lesson: Lesson,
  pick: ((blockId: string, option: number) => void) | undefined,
) {
  useEffect(() => {
    if (pick === undefined) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || !/^[1-9]$/.test(event.key)) return;
      if (isTextField(event.target)) return;
      const quiz = lesson.blocks.find((block) => block._tag === "Quiz" && block.reveal === null);
      if (quiz?._tag !== "Quiz") return;
      const option = Number(event.key) - 1;
      if (option >= quiz.options.length || quiz.picks.includes(option)) return;
      event.preventDefault();
      pick(quiz.id, option);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lesson, pick]);
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [contenteditable]:not([contenteditable='false'])",
      ) !== null)
  );
}
