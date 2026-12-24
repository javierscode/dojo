import { type ReactNode, useRef } from "react";
import type { PassageSource } from "@/domain/value-objects/message.vo";
import { AskAboutThis } from "@/ui/components/chat/AskAboutThis";
import { ReadOnlyNote } from "./ReadOnlyNote";

export type ViewPageProps = {
  /** Above the title, such as the reader's link back to its list. */
  back?: ReactNode;
  /** Left out when there is nothing to name, such as a reference that doesn't exist. */
  title?: string;
  /** A line under the title, such as how many sources there are. */
  subheading?: ReactNode;
  /** What the read-only note at the end names, such as "your mission". */
  what: string;
  /** Where a passage selected in the content comes from; without it, the view offers no asking. */
  source?: PassageSource | null;
  /** What the content renders, such as its Markdown; a new one remounts it, dropping any tint. */
  revision?: string;
  children: ReactNode;
};

/** One of the Dojo's views, as a full page in the centre: its title, its content, then the note. */
export function ViewPage({
  back,
  title,
  subheading,
  what,
  source = null,
  revision,
  children,
}: ViewPageProps) {
  const content = useRef<HTMLDivElement>(null);
  return (
    <div className="mx-auto max-w-[72ch] px-10 pt-2 pb-30">
      {back}
      {title === undefined ? null : (
        <div className="mb-6">
          <h1 className="mb-1.5 text-[28px] leading-[1.15] font-bold tracking-[-0.02em]">
            {title}
          </h1>
          {subheading === undefined ? null : (
            <p className="text-sm text-muted-foreground">{subheading}</p>
          )}
        </div>
      )}
      {/* A tint splits the text React rendered, so React can't update it in place. */}
      <div key={revision} ref={content}>
        {children}
      </div>
      <ReadOnlyNote what={what} />
      {source === null ? null : <AskAboutThis within={content} sourceOf={() => source} />}
    </div>
  );
}
