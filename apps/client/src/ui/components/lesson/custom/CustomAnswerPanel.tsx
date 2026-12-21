import { CircleCheckIcon, LockIcon, PlayIcon } from "lucide-react";
import type { ReactNode } from "react";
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
  onAnswer?: ((value: CustomBlock["value"]) => void) | undefined;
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
  onState,
  footer,
}: CustomAnswerPanelProps) {
  return (
    <PracticePanel
      blockId={block.id}
      number={number}
      icon={<PlayIcon />}
      label="Interactive"
      meta={status(block, finished)}
      footer={footer}
    >
      <CustomBlockFrame
        // The tutor's fix to a block loads at once, broken or not.
        key={block.version}
        src={src}
        title={`Interactive: ${block.id}`}
        source={source}
        answer={block.value}
        state={block.state}
        readOnly={finished}
        onAnswer={finished ? undefined : onAnswer}
        onState={onState}
      />
    </PracticePanel>
  );
}

function status(block: CustomBlock, finished: boolean): ReactNode {
  if (finished)
    return (
      <span className="inline-flex items-center gap-1.5">
        <LockIcon aria-hidden="true" className="size-3.5" />
        Read-only
      </span>
    );
  if (block.value === null) return "Not answered";
  return (
    <span className="inline-flex items-center gap-1.5 text-(--success-ink)">
      <CircleCheckIcon aria-hidden="true" className="size-3.5" />
      Answered
    </span>
  );
}
