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
  /** Saves a freeform block's answer; without it, no freeform block can be written in. */
  onAnswer?: ((blockId: string, text: string) => void) | undefined;
  onReveal?: ((blockId: string) => void) | undefined;
};

/** A lesson's blocks in order, the practice ones numbered. */
export function LessonBlocks({
  blocks,
  drafting = false,
  onPick,
  onAnswer,
  onReveal,
}: LessonBlocksProps) {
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
      <Block
        key={index}
        block={block}
        number={numbers[index] ?? null}
        onPick={onPick}
        onAnswer={onAnswer}
        onReveal={onReveal}
      />
    ),
  );
}

function Block({
  block,
  number,
  onPick,
  onAnswer,
  onReveal,
}: {
  block: LessonBlock;
  number: number | null;
} & Pick<LessonBlocksProps, "onPick" | "onAnswer" | "onReveal">) {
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
      return (
        <FreeformBlock
          // What the learner is typing belongs to this block, wherever a republish moves it.
          key={block.id}
          block={block}
          number={number ?? 0}
          onAnswer={onAnswer === undefined ? undefined : (text) => onAnswer(block.id, text)}
          onReveal={onReveal === undefined ? undefined : () => onReveal(block.id)}
        />
      );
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
