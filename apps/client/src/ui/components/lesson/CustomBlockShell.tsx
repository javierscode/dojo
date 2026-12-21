import type { DojoId } from "@dojo/api-schema";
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
  footer?: ReactNode;
};

/**
 * A `custom` block, served by main on its own scheme: a numbered "Interactive" panel when it
 * records an answer, else an unnumbered figure.
 */
export function CustomBlockShell({ block, dojoId, lesson, number, footer }: CustomBlockShellProps) {
  const src = `dojo-block://${dojoId}/${lesson}/${block.id}`;
  if (block.answer && number !== null)
    return <CustomAnswerPanel src={src} blockId={block.id} number={number} footer={footer} />;
  return <CustomFigure src={src} blockId={block.id} />;
}
