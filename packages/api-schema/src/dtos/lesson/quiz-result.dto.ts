import * as Schema from "effect/Schema";
import { QuizRevealDto } from "./quiz-reveal.dto";

/** A pick's correction; `reveal` comes once the learner is right or out of attempts. */
export const QuizResultDto = Schema.Struct({
  correct: Schema.Boolean,
  attemptsLeft: Schema.Int,
  reveal: Schema.NullOr(QuizRevealDto),
});
export type QuizResultDto = typeof QuizResultDto.Type;
