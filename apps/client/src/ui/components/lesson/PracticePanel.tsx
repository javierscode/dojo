import type { ReactNode } from "react";
import { useId } from "react";

export type PracticePanelProps = {
  /** The block's id, which a verdict chip scrolls to. */
  blockId: string;
  /** Its place among the lesson's practice blocks, from 1. */
  number: number;
  icon: ReactNode;
  label: string;
  /** What the head says on its right, such as the attempts or the status. */
  meta?: ReactNode;
  children?: ReactNode;
  /** A strip across its bottom, such as where its review stands. */
  footer?: ReactNode;
};

/** A block the learner answers: a tinted panel, numbered in the lesson's margin. */
export function PracticePanel({
  blockId,
  number,
  icon,
  label,
  meta,
  children,
  footer,
}: PracticePanelProps) {
  const headId = useId();
  return (
    <section
      data-slot="practice-panel"
      data-block-id={blockId}
      aria-labelledby={headId}
      className="relative my-8 rounded-(--radius) bg-[color-mix(in_oklch,var(--primary)_6%,var(--background))] px-[22px] py-5 font-sans text-[15px]"
    >
      <span
        data-slot="practice-panel-number"
        aria-hidden="true"
        className="absolute top-3.5 -left-15 text-[28px] leading-none font-semibold text-[color-mix(in_oklch,var(--primary)_70%,transparent)] tabular-nums"
      >
        {String(number).padStart(2, "0")}
      </span>
      <div
        data-slot="practice-panel-head"
        className="mb-2 flex items-center gap-2 text-[13px] font-semibold text-primary"
      >
        <span aria-hidden="true" className="flex [&_svg]:size-4">
          {icon}
        </span>
        <span id={headId}>{label}</span>
        {meta === undefined ? null : (
          <span className="ml-auto text-xs font-normal text-muted-foreground">{meta}</span>
        )}
      </div>
      {children}
      {footer}
    </section>
  );
}
