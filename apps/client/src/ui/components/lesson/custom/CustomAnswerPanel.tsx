import { CircleCheckIcon, LockIcon, PlayIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { useAutosave } from "../../../../application/hooks/lesson/use-autosave.hook";
import type { CustomBlock } from "../../../../domain/entities/lesson.entity";
import type { PassageSource } from "../../../../domain/value-objects/message.vo";
import { PracticePanel } from "../PracticePanel";
import { CustomBlockFrame } from "./CustomBlockFrame";

export type CustomAnswerPanelProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  block: CustomBlock;
  /** Its place among the lesson's practice blocks, from 1. */
  number: number;
  source: PassageSource;
  /** The lesson is finished, which freezes the answer: the block reloads read-only. */
  finished?: boolean | undefined;
  /** Saves the answer the block records; without it, as in a draft, nothing is saved. */
  onAnswer?: ((value: CustomBlock["value"]) => Promise<unknown>) | undefined;
  /** An answer whose save failed before the block last left the page; it comes back and goes again. */
  unsaved?: { readonly value: CustomBlock["value"] } | undefined;
  /** Saves the block's UI state, which a finished lesson still keeps. */
  onState?: ((value: CustomBlock["state"]) => void) | undefined;
  footer?: ReactNode;
};

/** A `custom` block marked `answer`: a numbered practice panel headed "Interactive". */
export function CustomAnswerPanel({
  src,
  block,
  number,
  source,
  finished = false,
  onAnswer,
  unsaved,
  onState,
  footer,
}: CustomAnswerPanelProps) {
  const answerable = onAnswer !== undefined && !finished;
  const leftOver = answerable ? unsaved : undefined;
  // The block records an answer once it's final, so it goes at once.
  const { schedule, flush, failed } = useAutosave(answerable ? onAnswer : undefined, {
    pauseMs: 0,
    leftOver,
  });
  const record = (value: CustomBlock["value"]) => {
    schedule(value);
    flush();
  };
  // Main writes the saved answer into the block's page, which its scripts read before `init`, so
  // a block mounted with a left-over answer loads again once main has saved it.
  const [restoring, setRestoring] = useState(leftOver !== undefined);
  if (restoring && leftOver === undefined) setRestoring(false);
  return (
    <PracticePanel
      blockId={block.id}
      number={number}
      icon={<PlayIcon />}
      label="Interactive"
      meta={status(block, finished, answerable && failed)}
      footer={footer}
    >
      <CustomBlockFrame
        // The tutor's fix to a block loads at once, broken or not.
        key={`${block.version}:${restoring}`}
        src={src}
        title={`Interactive: ${block.id}`}
        source={source}
        answer={leftOver === undefined ? block.value : leftOver.value}
        state={block.state}
        readOnly={finished}
        onAnswer={answerable ? record : undefined}
        onState={onState}
      />
    </PracticePanel>
  );
}

function status(block: CustomBlock, finished: boolean, failed: boolean): ReactNode {
  if (finished)
    return (
      <span className="inline-flex items-center gap-1.5">
        <LockIcon aria-hidden="true" className="size-3.5" />
        Read-only
      </span>
    );
  if (failed) return "Not saved, trying again";
  if (block.value === null) return "Not answered";
  return (
    <span className="inline-flex items-center gap-1.5 text-(--success-ink)">
      <CircleCheckIcon aria-hidden="true" className="size-3.5" />
      Answered
    </span>
  );
}
