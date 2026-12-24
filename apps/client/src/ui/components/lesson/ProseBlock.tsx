import type { ProseBlock as ProseBlockData } from "@/domain/entities/lesson.entity";
import { Markdown } from "@/ui/components/shared/Markdown";

export type ProseBlockProps = { block: ProseBlockData };

/** The lesson's reading, set for reading. */
export function ProseBlock({ block }: ProseBlockProps) {
  return (
    <Markdown className="my-4 font-serif text-lg leading-[1.65] [&_h2]:mt-10 [&_h2]:font-sans [&_h2]:text-[21px] [&_p]:mb-4">
      {block.markdown}
    </Markdown>
  );
}
