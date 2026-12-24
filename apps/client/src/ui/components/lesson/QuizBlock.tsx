import { CircleHelpIcon, FlameIcon } from "lucide-react";
import type { QuizBlock as QuizBlockData } from "../../../domain/entities/lesson.entity";
import { Markdown } from "../shared/Markdown";
import { PracticePanel } from "./PracticePanel";

export type QuizBlockProps = { block: QuizBlockData; number: number };

/** A question with its options, which the learner can't pick yet. */
export function QuizBlock({ block, number }: QuizBlockProps) {
  return (
    <PracticePanel
      number={number}
      icon={block.warmup ? <FlameIcon /> : <CircleHelpIcon />}
      label={block.warmup ? "Warm-up" : "Quiz"}
      meta={`${block.attempts} ${block.attempts === 1 ? "attempt" : "attempts"}`}
    >
      <p className="mb-3.5 text-base leading-[1.45] font-medium">
        <Markdown inline>{block.question}</Markdown>
      </p>
      <div className="grid gap-2">
        {block.options.map((option, index) => (
          <button
            // Options keep their order, so their place is their identity.
            key={index}
            type="button"
            disabled
            className="flex w-full items-center gap-3 rounded-[calc(var(--radius)-2px)] bg-background px-3 py-2.5 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--border)]"
          >
            <kbd className="grid size-[22px] flex-none place-items-center rounded-[calc(var(--radius)-5px)] border bg-muted text-[11px] font-semibold text-muted-foreground">
              {index + 1}
            </kbd>
            <span>
              <Markdown inline>{option.text}</Markdown>
            </span>
          </button>
        ))}
      </div>
    </PracticePanel>
  );
}
