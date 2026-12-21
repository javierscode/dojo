import type { LessonBlock } from "../../../domain/entities/lesson.entity";
import { CodeBlock } from "./CodeBlock";
import { CustomBlockShell } from "./CustomBlockShell";
import { FreeformBlock } from "./FreeformBlock";
import { ProseBlock } from "./ProseBlock";
import { QuizBlock } from "./QuizBlock";

export type LessonBlocksProps = {
  blocks: ReadonlyArray<LessonBlock>;
  /** Each block lands as the tutor writes it, as a part of the draft. */
  drafting?: boolean;
  /** Picks a quiz's option, from 0; without it, no quiz can be answered. */
  onPick?: ((blockId: string, option: number) => void) | undefined;
};

/** A lesson's blocks in order, the practice ones numbered. */
export function LessonBlocks({ blocks, drafting = false, onPick }: LessonBlocksProps) {
  const numbers = practiceNumbers(blocks);
  // A lesson's blocks keep their order while it is open, so their place is their identity.
  return blocks.map((block, index) =>
    drafting ? (
      <div
        key={index}
        data-slot="draft-block"
        className="animate-in duration-450 ease-out fade-in slide-in-from-bottom-2.5 motion-reduce:animate-none"
      >
        <Block block={block} number={numbers[index] ?? null} />
      </div>
    ) : (
      <Block key={index} block={block} number={numbers[index] ?? null} onPick={onPick} />
    ),
  );
}

function Block({
  block,
  number,
  onPick,
}: {
  block: LessonBlock;
  number: number | null;
  onPick?: ((blockId: string, option: number) => void) | undefined;
}) {
  switch (block._tag) {
    case "Prose":
      return <ProseBlock block={block} />;
    case "Code":
      return <CodeBlock block={block} />;
    case "Quiz":
      return (
        <QuizBlock
          block={block}
          number={number ?? 0}
          onPick={onPick === undefined ? undefined : (option) => onPick(block.id, option)}
        />
      );
    case "Freeform":
      return <FreeformBlock block={block} number={number ?? 0} />;
    case "Custom":
      return <CustomBlockShell block={block} number={number} />;
  }
}

// Quizzes, freeform blocks and custom blocks that record an answer are numbered 1, 2, 3… in order;
// the rest have no number.
function practiceNumbers(blocks: ReadonlyArray<LessonBlock>): ReadonlyArray<number | null> {
  let count = 0;
  return blocks.map((block) => {
    const practice =
      block._tag === "Quiz" ||
      block._tag === "Freeform" ||
      (block._tag === "Custom" && block.answer);
    if (!practice) return null;
    count += 1;
    return count;
  });
}
