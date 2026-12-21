import * as Schema from "effect/Schema";
import { QuizOptionDto } from "./quiz-option.dto";

export const QuizBlockDto = Schema.TaggedStruct("Quiz", {
  id: Schema.String,
  warmup: Schema.Boolean,
  question: Schema.String,
  attempts: Schema.Int,
  options: Schema.Array(QuizOptionDto),
});
export type QuizBlockDto = typeof QuizBlockDto.Type;
