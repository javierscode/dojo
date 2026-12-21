import { PlayIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PracticePanel } from "../PracticePanel";
import { CustomBlockFrame } from "./CustomBlockFrame";

export type CustomAnswerPanelProps = {
  /** The block's page, `dojo-block://<dojoId>/<lesson>/<blockId>`. */
  src: string;
  blockId: string;
  /** Its place among the lesson's practice blocks, from 1. */
  number: number;
  footer?: ReactNode;
};

/** A `custom` block marked `answer`: a numbered practice panel headed "Interactive". */
export function CustomAnswerPanel({ src, blockId, number, footer }: CustomAnswerPanelProps) {
  return (
    <PracticePanel
      blockId={blockId}
      number={number}
      icon={<PlayIcon />}
      label="Interactive"
      meta="Not answered"
      footer={footer}
    >
      <CustomBlockFrame src={src} title={`Interactive: ${blockId}`} />
    </PracticePanel>
  );
}
