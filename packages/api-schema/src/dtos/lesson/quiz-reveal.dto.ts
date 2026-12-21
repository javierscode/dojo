import * as Schema from "effect/Schema";

/** A finished quiz's answer: the correct option, each option's explanation and the general one. */
export const QuizRevealDto = Schema.Struct({
  correctOption: Schema.Int,
  explanations: Schema.Array(Schema.Struct({ option: Schema.Int, text: Schema.String })),
  explanation: Schema.NullOr(Schema.String),
});
export type QuizRevealDto = typeof QuizRevealDto.Type;
