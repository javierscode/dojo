import * as Schema from "effect/Schema";

/** Only its text: whether it is correct, and why, wait for the quiz's reveal. */
export const QuizOptionDto = Schema.Struct({ text: Schema.String });
export type QuizOptionDto = typeof QuizOptionDto.Type;
