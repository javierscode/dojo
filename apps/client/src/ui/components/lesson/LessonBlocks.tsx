import type { DojoId } from "@dojo/api-schema";
import type { ReactNode } from "react";
import type { CustomBlock, LessonBlock } from "../../../domain/entities/lesson.entity";
import { CodeBlock } from "./CodeBlock";
import { CustomBlockShell } from "./CustomBlockShell";
import { FreeformBlock } from "./FreeformBlock";
import { ProseBlock } from "./ProseBlock";
import { QuizBlock } from "./QuizBlock";

export type LessonBlocksProps = {
  dojoId: DojoId;
  /** The lesson's number, which serves its custom blocks. */
  lesson: number;
  blocks: ReadonlyArray<LessonBlock>;
  /** Each block lands as the tutor writes it, as a part of the draft. */
  drafting?: boolean;
  /** The lesson is finished, which freezes the custom blocks marked `answer`. */
  finished?: boolean | undefined;
  /** Picks a quiz's option, from 0; without it, no quiz can be answered. */
  onPick?: ((blockId: string, option: number) => void) | undefined;
  /** Saves a freeform block's answer; without it, no freeform block can be written in. */
  onAnswer?: ((blockId: string, text: string) => Promise<unknown>) | undefined;
  onReveal?: ((blockId: string) => void) | undefined;
  /** A freeform block's text whose save failed when it last left the page, by block id. */
  unsavedOf?: ((blockId: string) => string | undefined) | undefined;
  /** Saves the answer a custom block records; without it, none is saved. */
  onBlockAnswer?: ((blockId: string, value: CustomBlock["value"]) => Promise<unknown>) | undefined;
  /** A custom block's answer whose save failed when it last left the page, by block id. */
  unsavedBlockAnswerOf?:
    | ((blockId: string) => { readonly value: CustomBlock["value"] } | undefined)
    | undefined;
  /** Saves a custom block's UI state; without it, none is saved. */
  onBlockState?: ((blockId: string, value: CustomBlock["state"]) => void) | undefined;
  /** What each answer-holding block shows across its bottom, by block id. */
  footerOf?: ((blockId: string) => ReactNode) | undefined;
};

/** A lesson's blocks in order, the practice ones numbered. */
export function LessonBlocks({
  dojoId,
  lesson,
  blocks,
  drafting = false,
  finished,
  onPick,
  onAnswer,
  onReveal,
  unsavedOf,
  onBlockAnswer,
  unsavedBlockAnswerOf,
  onBlockState,
  footerOf,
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
        <Block dojoId={dojoId} lesson={lesson} block={block} number={numbers[index] ?? null} />
      </div>
    ) : (
      <Block
        key={index}
        dojoId={dojoId}
        lesson={lesson}
        block={block}
        number={numbers[index] ?? null}
        finished={finished}
        onPick={onPick}
        onAnswer={onAnswer}
        onReveal={onReveal}
        unsavedOf={unsavedOf}
        onBlockAnswer={onBlockAnswer}
        unsavedBlockAnswerOf={unsavedBlockAnswerOf}
        onBlockState={onBlockState}
        footerOf={footerOf}
      />
    ),
  );
}

function Block({
  dojoId,
  lesson,
  block,
  number,
  finished,
  onPick,
  onAnswer,
  onReveal,
  unsavedOf,
  onBlockAnswer,
  unsavedBlockAnswerOf,
  onBlockState,
  footerOf,
}: {
  block: LessonBlock;
  number: number | null;
} & Pick<
  LessonBlocksProps,
  | "dojoId"
  | "lesson"
  | "finished"
  | "onPick"
  | "onAnswer"
  | "onReveal"
  | "unsavedOf"
  | "onBlockAnswer"
  | "unsavedBlockAnswerOf"
  | "onBlockState"
  | "footerOf"
>) {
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
          footer={footerOf?.(block.id)}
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
          unsaved={unsavedOf?.(block.id)}
          footer={footerOf?.(block.id)}
        />
      );
    case "Custom":
      return (
        <CustomBlockShell
          block={block}
          dojoId={dojoId}
          lesson={lesson}
          number={number}
          label={labelOf(block, number)}
          finished={finished}
          onAnswer={
            onBlockAnswer === undefined ? undefined : (value) => onBlockAnswer(block.id, value)
          }
          unsaved={unsavedBlockAnswerOf?.(block.id)}
          onState={
            onBlockState === undefined ? undefined : (value) => onBlockState(block.id, value)
          }
          footer={block.answer ? footerOf?.(block.id) : undefined}
        />
      );
  }
}

// Quizzes, freeform blocks and custom blocks that record an answer are numbered 1, 2, 3… in order;
// the rest have no number.
function practiceNumbers(blocks: ReadonlyArray<LessonBlock>): ReadonlyArray<number | null> {
  let count = 0;
  return blocks.map((block) => {
    if (!holdsAnswer(block)) return null;
    count += 1;
    return count;
  });
}

/**
 * The block a passage selected in the lesson comes from, by id, and how the lesson names it: its
 * type and panel number, as in "quiz 01", or "figure". Text outside the panels and figures is
 * "prose", named "text".
 */
export function passageBlockOf(
  blocks: ReadonlyArray<LessonBlock>,
  blockId: string | null,
): { readonly blockId: string; readonly label: string } {
  const numbers = practiceNumbers(blocks);
  const index = blocks.findIndex((block) => "id" in block && block.id === blockId);
  const block = blocks[index];
  const number = numbers[index];
  if (blockId === null || block === undefined || (number == null && block._tag !== "Custom"))
    return { blockId: "prose", label: "text" };
  return { blockId, label: labelOf(block, number ?? null) };
}

// A panel is named by its kind and number, as "quiz 01" or "interactive 02"; the one other block a
// passage names, a custom figure, has neither.
function labelOf(block: LessonBlock, number: number | null): string {
  if (number === null) return "figure";
  const kind = block._tag === "Custom" ? "interactive" : block._tag.toLowerCase();
  return `${kind} ${String(number).padStart(2, "0")}`;
}

/** Whether the learner answers the block: a quiz, a freeform block, or a custom one marked `answer`. */
export function holdsAnswer(block: LessonBlock): boolean {
  return (
    block._tag === "Quiz" || block._tag === "Freeform" || (block._tag === "Custom" && block.answer)
  );
}

/**
 * Whether the learner has answered the block: a quiz once picked, a freeform block once its text
 * isn't blank, a custom block marked `answer` once it recorded an answer.
 */
export function isAnswered(block: LessonBlock): boolean {
  if (block._tag === "Quiz") return block.picks.length > 0;
  if (block._tag === "Freeform") return block.answer.trim() !== "";
  if (block._tag === "Custom") return block.answer && block.value !== null;
  return false;
}
