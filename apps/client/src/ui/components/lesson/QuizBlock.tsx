import { cn } from "@dojo/ui/lib/utils";
import { CheckIcon, CircleHelpIcon, FlameIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { QuizBlock as QuizBlockData } from "@/domain/entities/lesson.entity";
import { Markdown } from "@/ui/components/shared/Markdown";
import { PracticePanel } from "./PracticePanel";

export type QuizBlockProps = {
  block: QuizBlockData;
  number: number;
  /** Picks an option, from 0; without it, as in a draft, nothing can be picked. */
  onPick?: ((option: number) => void) | undefined;
  footer?: ReactNode;
};

type OptionState = "idle" | "spent" | "correct" | "wrong";

/**
 * A question with its options. A wrong pick is marked and nothing else is said, so the next try
 * stays recall; the answer and the explanations wait until the learner is right or out of tries.
 */
export function QuizBlock({ block, number, onPick, footer }: QuizBlockProps) {
  const { reveal, picks } = block;
  const why = new Map(reveal?.explanations.map(({ option, text }) => [option, text]));
  return (
    <PracticePanel
      blockId={block.id}
      number={number}
      icon={block.warmup ? <FlameIcon /> : <CircleHelpIcon />}
      label={block.warmup ? "Warm-up" : "Quiz"}
      meta={<QuizStatus block={block} />}
      footer={footer}
    >
      <p className="mb-3.5 text-base leading-[1.45] font-medium">
        <Markdown inline>{block.question}</Markdown>
      </p>
      <div className="grid gap-2">
        {block.options.map((option, index) => {
          const state = optionState(block, index);
          const explanation = state === "correct" || state === "wrong" ? why.get(index) : undefined;
          return (
            <button
              // Options keep their order, so their place is their identity.
              key={index}
              type="button"
              data-state={state}
              disabled={onPick === undefined || reveal !== null || picks.includes(index)}
              onClick={() => onPick?.(index)}
              className={cn(
                "group/option flex w-full items-start gap-3 rounded-[calc(var(--radius)-2px)] bg-background px-3 py-2.5 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_var(--border)] disabled:cursor-default enabled:hover:shadow-[0_1px_2px_rgb(0_0_0/0.06),0_0_0_1px_color-mix(in_srgb,var(--primary)_45%,var(--border))]",
                OPTION_STYLES[state],
              )}
            >
              <kbd
                className={cn(
                  "grid size-[22px] flex-none place-items-center rounded-[calc(var(--radius)-5px)] border bg-muted text-[11px] font-semibold text-muted-foreground",
                  KEY_STYLES[state],
                )}
              >
                {index + 1}
              </kbd>
              <span className="min-w-0 flex-1 pt-px">
                <span className={cn(state === "spent" && "text-muted-foreground")}>
                  <Markdown inline>{option.text}</Markdown>
                </span>
                {explanation === undefined ? null : (
                  <span
                    data-slot="quiz-why"
                    className="mt-1.5 block text-[13.5px] leading-normal text-muted-foreground"
                  >
                    <strong className="font-semibold text-foreground">
                      {state === "correct" ? "Why:" : "Why not:"}
                    </strong>{" "}
                    <Markdown inline>{explanation}</Markdown>
                  </span>
                )}
              </span>
              <Mark state={state} />
            </button>
          );
        })}
      </div>
      {reveal?.explanation == null ? null : (
        <p className="mt-3 text-[13.5px] leading-normal text-muted-foreground">
          <Markdown inline>{reveal.explanation}</Markdown>
        </p>
      )}
    </PracticePanel>
  );
}

function QuizStatus({ block }: { block: QuizBlockData }) {
  const { reveal, picks, attempts } = block;
  if (reveal !== null) {
    if (!picks.includes(reveal.correctOption))
      return <span className="font-medium text-(--destructive-ink)">Missed</span>;
    return (
      <span className="font-medium text-(--success-ink)">
        {picks.length === 1 ? "Got it" : `Got it on try ${picks.length}`}
      </span>
    );
  }
  // Until the quiz is over, every pick was wrong.
  const left = attempts - picks.length;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className="inline-flex items-center gap-1">
        {Array.from({ length: attempts }, (_, index) => (
          <i
            key={index}
            className={cn(
              "block size-[7px] rounded-full",
              index < picks.length
                ? "shadow-[inset_0_0_0_1.5px_color-mix(in_srgb,var(--muted-foreground)_60%,transparent)]"
                : "bg-primary",
            )}
          />
        ))}
      </span>
      {left} {left === 1 ? "try" : "tries"} left
    </span>
  );
}

function Mark({ state }: { state: OptionState }) {
  if (state === "correct")
    return (
      <CheckIcon
        role="img"
        aria-label="Correct"
        className="mt-[3px] size-4 flex-none text-success"
      />
    );
  if (state === "spent" || state === "wrong")
    return (
      <XIcon role="img" aria-label="Wrong" className="mt-[3px] size-4 flex-none text-destructive" />
    );
  return null;
}

function optionState(block: QuizBlockData, index: number): OptionState {
  const picked = block.picks.includes(index);
  if (block.reveal === null) return picked ? "spent" : "idle";
  if (index === block.reveal.correctOption) return "correct";
  return picked ? "wrong" : "idle";
}

const OPTION_STYLES: Record<OptionState, string> = {
  idle: "",
  spent:
    "bg-[color-mix(in_srgb,var(--destructive)_5%,var(--background))] shadow-[0_0_0_1px_color-mix(in_srgb,var(--destructive)_55%,var(--border))]",
  correct:
    "bg-[color-mix(in_srgb,var(--success)_10%,var(--background))] shadow-[0_0_0_2px_var(--success)]",
  wrong:
    "bg-[color-mix(in_srgb,var(--destructive)_9%,var(--background))] shadow-[0_0_0_2px_var(--destructive)]",
};

const KEY_STYLES: Record<OptionState, string> = {
  idle: "",
  spent:
    "border-transparent bg-[color-mix(in_srgb,var(--destructive)_75%,var(--background))] text-background",
  correct: "border-transparent bg-success text-background",
  wrong: "border-transparent bg-destructive text-background",
};
