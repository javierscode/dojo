import type * as Api from "@dojo/api-schema";
import { Option } from "effect";
import type { Block, QuizReveal } from "@/domain/entities/block.entity";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";

/**
 * A block as the learner may see it: no option says whether it is correct and no explanation
 * goes out until `progress` says the quiz is over, no solution until the learner revealed it, and
 * no custom HTML, only what the block saved and a version of its HTML. A draft has no progress.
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
        version: versionOf(block.html),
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

// FNV-1a over the HTML's UTF-16 code units: pure, so the domain needs no crypto, and enough to tell
// the tutor's fix from the block it replaces.
function versionOf(html: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < html.length; index += 1) {
    hash ^= html.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}
