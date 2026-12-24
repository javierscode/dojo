import * as Schema from "effect/Schema";

/** The learner already got the quiz or ran out of attempts. */
export const QuizAlreadyDoneErrorDto = Schema.TaggedStruct("QuizAlreadyDone", {});
export type QuizAlreadyDoneErrorDto = typeof QuizAlreadyDoneErrorDto.Type;
