import * as Schema from "effect/Schema";
import { QuizReveal } from "./lesson.entity";

/** A pick's correction; `reveal` comes once the learner is right or out of attempts. */
export const QuizResult = Schema.Struct({
  correct: Schema.Boolean,
  attemptsLeft: Schema.Int,
  reveal: Schema.NullOr(QuizReveal),
});
export type QuizResult = typeof QuizResult.Type;
