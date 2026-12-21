import type { ReactNode } from "react";
import { ReadOnlyNote } from "./ReadOnlyNote";

export type ViewPageProps = {
  title: string;
  /** A line under the title, such as how many sources there are. */
  subheading?: ReactNode;
  /** What the read-only note at the end names, such as "your mission". */
  what: string;
  children: ReactNode;
};

/** One of the Dojo's views, as a full page in the centre: its title, its content, then the note. */
export function ViewPage({ title, subheading, what, children }: ViewPageProps) {
  return (
    <div className="mx-auto max-w-[72ch] px-10 pt-2 pb-30">
      <div className="mb-6">
        <h1 className="mb-1.5 text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">{title}</h1>
        {subheading === undefined ? null : (
          <p className="text-sm text-muted-foreground">{subheading}</p>
        )}
      </div>
      {children}
      <ReadOnlyNote what={what} />
    </div>
  );
}
