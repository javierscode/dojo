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
  /** The lesson is finished, which freezes a block marked `answer`. */
  finished?: boolean | undefined;
  /** Saves the answer the block records; without it, as in a draft, nothing is saved. */
  onAnswer?: ((value: CustomBlock["value"]) => Promise<unknown>) | undefined;
  /** An answer whose save failed before the block last left the page; it comes back and goes again. */
  unsaved?: { readonly value: CustomBlock["value"] } | undefined;
  /** Saves the block's UI state; without it, as in a draft, nothing is saved. */
  onState?: ((value: CustomBlock["state"]) => void) | undefined;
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
  finished,
  onAnswer,
  unsaved,
  onState,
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
        block={block}
        number={number}
        source={source}
        finished={finished}
        onAnswer={onAnswer}
        unsaved={unsaved}
        onState={onState}
        footer={footer}
      />
    );
  return <CustomFigure src={src} block={block} source={source} onState={onState} />;
}
