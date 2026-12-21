import type * as Api from "@dojo/api-schema";
import { Option } from "effect";
import type { Block, QuizReveal } from "../entities/block.entity";
import type { LessonProgress } from "../entities/lesson-progress.entity";

/**
 * A block as the learner may see it: no option says whether it is correct and no explanation
 * goes out until `progress` says the quiz is over, no solution until the learner revealed it, and
 * no custom HTML, which carries only what the block saved. A draft has no progress.
 */
export function blockView(block: Block, progress: LessonProgress | null): Api.LessonBlockDto {
  switch (block._tag) {
    case "ProseBlock":
      return { _tag: "Prose", markdown: block.markdown };
    case "CodeBlock":
      return { _tag: "Code", language: block.language, code: block.code };
    case "QuizBlock": {
      const picks = progress?.quizHistory[block.id]?.picks ?? [];
      return {
        _tag: "Quiz",
        id: block.id,
        warmup: block.warmup,
        question: block.question,
        attempts: block.attempts,
        options: block.options.map((option) => ({ text: option.text })),
        picks,
        reveal: block.outcome(picks) === null ? null : quizRevealDto(block.reveal()),
      };
    }
    case "FreeformBlock": {
      const answer = progress?.freeformAnswerOf(block.id);
      return {
        _tag: "Freeform",
        id: block.id,
        warmup: block.warmup,
        mode: block.mode,
        language: Option.getOrNull(block.language),
        prompt: block.prompt,
        answer: answer?.text ?? "",
        solution: answer?.revealed === true ? block.shownSolution() : null,
      };
    }
    case "CustomBlock":
      return {
        _tag: "Custom",
        id: block.id,
        answer: block.answer,
        value: progress?.customAnswerOf(block.id)?.value ?? null,
        state: progress?.uiState[block.id] ?? null,
      };
  }
}

export function quizRevealDto(reveal: QuizReveal): Api.QuizRevealDto {
  return {
    correctOption: reveal.correctOption,
    explanations: reveal.explanations,
    explanation: Option.getOrNull(reveal.explanation),
  };
}
