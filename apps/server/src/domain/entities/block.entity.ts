import { Option, Schema } from "effect";
import { BlockId } from "@/domain/value-objects/block-id.vo";

/** A run of plain Markdown between fences, `mermaid` fences included. */
export class ProseBlock extends Schema.TaggedClass<ProseBlock, { readonly brand: unique symbol }>()(
  "ProseBlock",
  { markdown: Schema.String },
) {}

/** A fence in any language but the block types and `mermaid`; "text" when it names none. */
export class CodeBlock extends Schema.TaggedClass<CodeBlock, { readonly brand: unique symbol }>()(
  "CodeBlock",
  { language: Schema.String, code: Schema.String },
) {}

export const QuizOption = Schema.Struct({
  text: Schema.NonEmptyString,
  correct: Schema.Boolean,
  explanation: Schema.Option(Schema.String),
});
export type QuizOption = typeof QuizOption.Type;

/** What a quiz shows once it is over: the correct option and every explanation it has. */
export const QuizReveal = Schema.Struct({
  correctOption: Schema.Int,
  explanations: Schema.Array(Schema.Struct({ option: Schema.Int, text: Schema.String })),
  explanation: Schema.Option(Schema.String),
});
export type QuizReveal = typeof QuizReveal.Type;

/** How a quiz ended, or `null` while the learner still has tries. */
export type QuizOutcome = "got-it" | "missed" | null;

export class QuizBlock extends Schema.TaggedClass<QuizBlock, { readonly brand: unique symbol }>()(
  "QuizBlock",
  {
    id: BlockId,
    warmup: Schema.Boolean,
    question: Schema.NonEmptyString,
    attempts: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1)),
    options: Schema.Array(QuizOption),
    /** The general explanation, shown with each option's own. */
    explanation: Schema.Option(Schema.String),
  },
) {
  /**
   * How `picks` end the quiz as it stands now. The tutor may republish it with another key or
   * fewer attempts, so the outcome is never stored.
   */
  outcome(picks: ReadonlyArray<number>): QuizOutcome {
    const wrong = this.wrongPicks(picks);
    if (wrong < picks.length) return "got-it";
    return wrong >= this.attempts ? "missed" : null;
  }

  /** The attempts `picks` leave; a right pick spends none. */
  attemptsLeft(picks: ReadonlyArray<number>): number {
    return this.attempts - this.wrongPicks(picks);
  }

  reveal(): QuizReveal {
    return {
      correctOption: this.options.findIndex((option) => option.correct),
      explanations: this.options.flatMap((option, index) =>
        Option.match(option.explanation, {
          onNone: () => [],
          onSome: (text) => [{ option: index, text }],
        }),
      ),
      explanation: this.explanation,
    };
  }

  private wrongPicks(picks: ReadonlyArray<number>): number {
    return picks.filter((pick) => this.options[pick]?.correct !== true).length;
  }
}

export const FreeformMode = Schema.Literals(["recall", "write", "code"]);
export type FreeformMode = typeof FreeformMode.Type;

export class FreeformBlock extends Schema.TaggedClass<
  FreeformBlock,
  { readonly brand: unique symbol }
>()("FreeformBlock", {
  id: BlockId,
  warmup: Schema.Boolean,
  mode: FreeformMode,
  /** What the `code` mode's editor highlights. */
  language: Schema.Option(Schema.String),
  prompt: Schema.NonEmptyString,
  solution: Schema.NonEmptyString,
}) {
  /** The solution as the learner reads it, without the newline a YAML block scalar ends with. */
  shownSolution(): string {
    return this.solution.trimEnd();
  }
}

/** Agent-written HTML; `answer` makes it a practice panel that records an answer. */
export class CustomBlock extends Schema.TaggedClass<
  CustomBlock,
  { readonly brand: unique symbol }
>()("CustomBlock", { id: BlockId, answer: Schema.Boolean, html: Schema.String }) {}

export const Block = Schema.Union([ProseBlock, CodeBlock, QuizBlock, FreeformBlock, CustomBlock]);
export type Block = typeof Block.Type;
