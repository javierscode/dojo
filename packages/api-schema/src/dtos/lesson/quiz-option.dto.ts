import * as Schema from "effect/Schema";

/** Only its text: whether it is correct, and why, stay on the server. */
export const QuizOptionDto = Schema.Struct({ text: Schema.String });
export type QuizOptionDto = typeof QuizOptionDto.Type;
