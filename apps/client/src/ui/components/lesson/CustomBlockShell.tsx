import { PlayIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { CustomBlock } from "../../../domain/entities/lesson.entity";
import { PracticePanel } from "./PracticePanel";

export type CustomBlockShellProps = {
  block: CustomBlock;
  /** Its place among the practice blocks; only a block marked `answer` has one. */
  number: number | null;
  /** Where the block's HTML runs. */
  children?: ReactNode;
  footer?: ReactNode;
};

/**
 * A `custom` block's frame: a numbered "Interactive" panel when it records an answer, else an
 * unnumbered figure.
 */
export function CustomBlockShell({ block, number, children, footer }: CustomBlockShellProps) {
  if (block.answer && number !== null)
    return (
      <PracticePanel
        blockId={block.id}
        number={number}
        icon={<PlayIcon />}
        label="Interactive"
        meta="Not answered"
        footer={footer}
      >
        <div className="min-h-24">{children}</div>
      </PracticePanel>
    );
  return (
    <figure className="my-6 overflow-hidden rounded-(--radius) border bg-card font-sans">
      <figcaption
        data-slot="custom-figure"
        className="flex items-center gap-2 border-b border-dashed px-3.5 py-2 text-xs font-medium text-muted-foreground"
      >
        <PlayIcon aria-hidden="true" className="size-3.5" />
        Interactive figure
      </figcaption>
      <div className="min-h-24 p-[18px]">{children}</div>
    </figure>
  );
}
