import { Button } from "@dojo/ui/components/button";
import { EyeIcon, FlameIcon, LockIcon, PencilIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useAutosave } from "@/application/hooks/lesson/use-autosave.hook";
import type { FreeformBlock as FreeformBlockData } from "@/domain/entities/lesson.entity";
import { languageName } from "@/ui/components/shared/CodeHighlighter";
import { Markdown } from "@/ui/components/shared/Markdown";
import { CodeEditor } from "./CodeEditor";
import { PracticePanel } from "./PracticePanel";

export type FreeformBlockProps = {
  block: FreeformBlockData;
  number: number;
  /** Saves what the learner wrote; without it, as in a draft, nothing can be written. */
  onAnswer?: ((text: string) => Promise<unknown>) | undefined;
  onReveal?: (() => void) | undefined;
  /** Text whose save failed before the block last left the page; it comes back and goes again. */
  unsaved?: string | undefined;
  footer?: ReactNode;
};

const SAVE_AFTER_MS = 500;

/**
 * A prompt the learner answers in their own words or code, saved once they pause. The solution
 * unlocks once they have written something, and revealing it freezes the answer.
 */
export function FreeformBlock({
  block,
  number,
  onAnswer,
  onReveal,
  unsaved,
  footer,
}: FreeformBlockProps) {
  const revealed = block.solution !== null;
  const answerable = onAnswer !== undefined && !revealed;
  const leftOver = answerable ? unsaved : undefined;
  const [text, setText] = useState(leftOver ?? block.answer);
  const { schedule, flush, failed } = useAutosave(answerable ? onAnswer : undefined, {
    pauseMs: SAVE_AFTER_MS,
    leftOver: leftOver === undefined ? undefined : { value: leftOver },
  });
  const written = text.trim() !== "";
  const status = revealed
    ? "Answer frozen"
    : answerable && failed
      ? "Not saved, trying again"
      : written && text === block.answer
        ? "Saved"
        : null;
  const write = (value: string) => {
    setText(value);
    schedule(value);
  };
  return (
    <PracticePanel
      blockId={block.id}
      number={number}
      icon={block.warmup ? <FlameIcon /> : <PencilIcon />}
      label={block.warmup ? "Warm-up" : MODE_LABELS[block.mode]}
      meta={freeformMeta(block, status)}
      footer={footer}
    >
      <p className="mb-3.5 text-base leading-[1.45] font-medium">
        <Markdown inline>{block.prompt}</Markdown>
      </p>
      {/* Leaving the field saves at once, so a finish or a reveal never waits on the pause. */}
      <div onBlur={flush}>
        {block.mode === "code" ? (
          <CodeEditor
            value={text}
            language={block.language ?? "text"}
            readOnly={!answerable}
            onChange={write}
          />
        ) : block.mode === "recall" ? (
          <input
            aria-label="Your answer"
            value={text}
            readOnly={!answerable}
            onChange={(event) => write(event.target.value)}
            className={FIELD}
          />
        ) : (
          <textarea
            aria-label="Your answer"
            value={text}
            readOnly={!answerable}
            rows={4}
            onChange={(event) => write(event.target.value)}
            className={`${FIELD} field-sizing-content min-h-28`}
          />
        )}
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          variant="outline"
          size="sm"
          disabled={!answerable || onReveal === undefined || !written}
          onClick={() => {
            flush();
            onReveal?.();
          }}
        >
          {written || revealed ? <EyeIcon /> : <LockIcon />}
          Show solution
        </Button>
        {onAnswer === undefined ? null : (
          <span data-slot="freeform-hint" className="text-xs text-muted-foreground">
            {revealed
              ? "Answer frozen"
              : written
                ? "Revealing the solution freezes your answer"
                : "Write something first"}
          </span>
        )}
      </div>
      {block.solution === null ? null : (
        <div
          data-slot="freeform-solution"
          className="mt-3 overflow-hidden rounded-(--radius) border bg-card"
        >
          <div className="border-b bg-muted px-3.5 py-1.5 text-xs font-medium text-muted-foreground">
            Solution
          </div>
          <Markdown className="px-4 py-3">{block.solution}</Markdown>
        </div>
      )}
    </PracticePanel>
  );
}

// The language and the status, with a dot between them that the head's text leaves out.
function freeformMeta(block: FreeformBlockData, status: string | null): ReactNode {
  const language =
    block.mode === "code" && block.language !== null ? languageName(block.language) : null;
  if (language === null && status === null) return undefined;
  return (
    <span className="inline-flex items-center gap-2">
      {language === null ? null : <span>{language}</span>}
      {status === null ? null : (
        <span className={language === null ? undefined : "before:mr-2 before:content-['·']"}>
          {status}
        </span>
      )}
    </span>
  );
}

const MODE_LABELS: Record<FreeformBlockData["mode"], string> = {
  recall: "Recall",
  write: "Write",
  code: "Recall in code",
};

const FIELD =
  "block w-full resize-none rounded-[calc(var(--radius)-2px)] border border-input bg-card px-3 py-2 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 read-only:opacity-85";
