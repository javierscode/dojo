import type * as Api from "@dojo/api-schema";
import { Option } from "effect";
import type { Block } from "../entities/block.entity";

/**
 * A block as the learner may see it before answering: no option says whether it is correct, and
 * no explanation, solution or custom HTML goes out.
 */
export function blockView(block: Block): Api.LessonBlockDto {
  switch (block._tag) {
    case "ProseBlock":
      return { _tag: "Prose", markdown: block.markdown };
    case "CodeBlock":
      return { _tag: "Code", language: block.language, code: block.code };
    case "QuizBlock":
      return {
        _tag: "Quiz",
        id: block.id,
        warmup: block.warmup,
        question: block.question,
        attempts: block.attempts,
        options: block.options.map((option) => ({ text: option.text })),
      };
    case "FreeformBlock":
      return {
        _tag: "Freeform",
        id: block.id,
        warmup: block.warmup,
        mode: block.mode,
        language: Option.getOrNull(block.language),
        prompt: block.prompt,
      };
    case "CustomBlock":
      return { _tag: "Custom", id: block.id, answer: block.answer };
  }
}
