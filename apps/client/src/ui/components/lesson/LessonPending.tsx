import { cn } from "@dojo/ui/lib/utils";
import type { ReactNode } from "react";
import { useId } from "react";

export type LessonPendingProps = {
  number: number;
  heading: string;
  note: string;
  /** Between the note and the blocks, such as the proposal. */
  children?: ReactNode;
};

/** A lesson's page before its blocks are written: its number, where it stands, and a skeleton. */
export function LessonPending({ number, heading, note, children }: LessonPendingProps) {
  const blocksId = useId();
  return (
    <div className="mx-auto max-w-[72ch] px-10 pt-2 pb-30">
      <p className="mb-2 text-sm text-muted-foreground">Lesson {number}</p>
      <h1 className="mb-2 text-[32px] leading-tight font-bold tracking-tight">{heading}</h1>
      <p className="mb-8 text-[15px] text-muted-foreground">{note}</p>
      {children}
      <section
        aria-labelledby={blocksId}
        className="rounded-(--radius) border border-dashed px-5 py-[18px]"
      >
        <h2 id={blocksId} className="text-sm font-semibold text-muted-foreground">
          Blocks
        </h2>
        <div aria-hidden="true" className="mt-3 space-y-2.5">
          {["w-[86%]", "w-[70%]", "w-[78%]"].map((width) => (
            <div key={width} className={cn("h-2.5 rounded-full bg-muted", width)} />
          ))}
        </div>
        <p className="mt-3 text-sm text-muted-foreground">Written once you agree.</p>
      </section>
    </div>
  );
}
