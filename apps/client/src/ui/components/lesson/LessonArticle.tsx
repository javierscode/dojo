import type { DojoId } from "@dojo/api-schema";
import { BookOpenIcon, ClockIcon, LockIcon, TargetIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useAnswerBlock } from "../../../application/mutations/lesson/use-answer-block.mutation";
import { useAnswerQuiz } from "../../../application/mutations/lesson/use-answer-quiz.mutation";
import { useFinishLesson } from "../../../application/mutations/lesson/use-finish-lesson.mutation";
import { useRevealSolution } from "../../../application/mutations/lesson/use-reveal-solution.mutation";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import { ExternalLink } from "../shared/ExternalLink";
import { BlockFooter } from "./BlockFooter";
import { ClosingSection } from "./ClosingSection";
import { FinishDialog } from "./FinishDialog";
import { holdsAnswer, isAnswered, LessonBlocks } from "./LessonBlocks";

export type LessonArticleProps = { dojoId: DojoId; lesson: Lesson };

/**
 * A published lesson: its title, objective and source, then its blocks in order, answerable until
 * the learner finishes it, then the closing section. ⌘↵ asks to finish it.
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
  const finishLesson = useFinishLesson();
  const [confirming, setConfirming] = useState(false);
  // A finish on its way already counts, so it can't be asked for twice.
  const askToFinish =
    lesson.finished || finishLesson.isPending ? undefined : () => setConfirming(true);
  useFinishKey(askToFinish);
  const answerHolding = lesson.blocks.filter(holdsAnswer);
  const answered = answerHolding.filter(isAnswered).length;
  return (
    <article className="mx-auto max-w-[calc(68ch+152px)] px-19 pt-4 pb-32">
      <header className="mb-10">
        <p
          data-slot="lesson-label"
          className="mb-2 flex items-center gap-2 text-sm text-muted-foreground"
        >
          Lesson {lesson.number}
          {lesson.finished ? (
            <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs">
              <LockIcon aria-hidden="true" className="size-3" />
              Finished
            </span>
          ) : null}
        </p>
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
      <LessonBlocks
        blocks={lesson.blocks}
        onPick={pick}
        onAnswer={answer}
        onReveal={reveal}
        footerOf={lesson.finished ? () => <BlockFooter status="waiting" /> : undefined}
      />
      {askToFinish === undefined ? (
        <ClosingSection stage="reviewing" />
      ) : (
        <ClosingSection
          stage="studying"
          number={lesson.number}
          answered={answered}
          total={answerHolding.length}
          onFinish={askToFinish}
        />
      )}
      <FinishDialog
        open={confirming && !lesson.finished}
        onOpenChange={setConfirming}
        number={lesson.number}
        blank={answerHolding.length - answered}
        onConfirm={() => {
          setConfirming(false);
          finishLesson.mutate({ dojoId, number: lesson.number });
        }}
      />
    </article>
  );
}

// ⌘↵ asks to finish, unless a field such as the composer already took the key.
function useFinishKey(askToFinish: (() => void) | undefined) {
  useEffect(() => {
    if (askToFinish === undefined) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || !event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.shiftKey || event.isComposing || event.defaultPrevented) return;
      event.preventDefault();
      askToFinish();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [askToFinish]);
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
