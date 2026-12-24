import { FlameIcon, PencilIcon } from "lucide-react";
import type { FreeformBlock as FreeformBlockData } from "../../../domain/entities/lesson.entity";
import { languageName } from "../shared/CodeHighlighter";
import { Markdown } from "../shared/Markdown";
import { PracticePanel } from "./PracticePanel";

export type FreeformBlockProps = { block: FreeformBlockData; number: number };

/** A prompt the learner answers in their own words or code, which they can't write in yet. */
export function FreeformBlock({ block, number }: FreeformBlockProps) {
  return (
    <PracticePanel
      number={number}
      icon={block.warmup ? <FlameIcon /> : <PencilIcon />}
      label={block.warmup ? "Warm-up" : MODE_LABELS[block.mode]}
      meta={
        block.mode === "code" && block.language !== null ? languageName(block.language) : undefined
      }
    >
      <p className="mb-3.5 text-base leading-[1.45] font-medium">
        <Markdown inline>{block.prompt}</Markdown>
      </p>
      {block.mode === "recall" ? (
        <input disabled aria-label="Your answer" className={FIELD} />
      ) : (
        <textarea
          disabled
          aria-label="Your answer"
          rows={block.mode === "code" ? 5 : 4}
          spellCheck={block.mode !== "code"}
          className={block.mode === "code" ? `${FIELD} font-mono text-[13px]` : FIELD}
        />
      )}
    </PracticePanel>
  );
}

const MODE_LABELS: Record<FreeformBlockData["mode"], string> = {
  recall: "Recall",
  write: "Write",
  code: "Recall in code",
};

const FIELD =
  "block w-full resize-none rounded-[calc(var(--radius)-2px)] border border-input bg-card px-3 py-2 disabled:opacity-85";
