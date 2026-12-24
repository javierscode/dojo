import * as Schema from "effect/Schema";
import { QuizOptionDto } from "./quiz-option.dto";
import { QuizRevealDto } from "./quiz-reveal.dto";

/** `picks` are the options the learner chose, from 0; `reveal` stays null until the quiz is over. */
export const QuizBlockDto = Schema.TaggedStruct("Quiz", {
  id: Schema.String,
  warmup: Schema.Boolean,
  question: Schema.String,
  attempts: Schema.Int,
  options: Schema.Array(QuizOptionDto),
  picks: Schema.Array(Schema.Int),
  reveal: Schema.NullOr(QuizRevealDto),
});
export type QuizBlockDto = typeof QuizBlockDto.Type;
