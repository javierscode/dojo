import { type DojoId, LessonNumber } from "@dojo/api-schema";
import type { ReactNode } from "react";
import type { CustomBlock } from "../../../domain/entities/lesson.entity";
import { CustomAnswerPanel } from "./custom/CustomAnswerPanel";
import { CustomFigure } from "./custom/CustomFigure";

export type CustomBlockShellProps = {
  block: CustomBlock;
  dojoId: DojoId;
  /** The lesson the block is in. */
  lesson: number;
  /** Its place among the practice blocks; only a block marked `answer` has one. */
  number: number | null;
  /** How the lesson names it in a passage, as "interactive 02" or "figure". */
  label: string;
  footer?: ReactNode;
};

/**
 * A `custom` block, served by main on its own scheme: a numbered "Interactive" panel when it
 * records an answer, else an unnumbered figure.
 */
export function CustomBlockShell({
  block,
  dojoId,
  lesson,
  number,
  label,
  footer,
}: CustomBlockShellProps) {
  const src = `dojo-block://${dojoId}/${lesson}/${block.id}`;
  const source = {
    _tag: "LessonBlock",
    lesson: LessonNumber.make(lesson),
    blockId: block.id,
    label,
  } as const;
  if (block.answer && number !== null)
    return (
      <CustomAnswerPanel
        src={src}
        blockId={block.id}
        number={number}
        source={source}
        footer={footer}
      />
    );
  return <CustomFigure src={src} blockId={block.id} source={source} />;
}
