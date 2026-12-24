import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import { QuizBlock } from "@/domain/entities/block.entity";
import { LessonProgressRepository } from "@/domain/repositories/lesson-progress.repository";
import { LessonNotFoundException } from "@/application/exceptions/lesson/lesson-not-found.exception";
import { QuizOptionNotFoundException } from "@/application/exceptions/lesson/quiz-option-not-found.exception";
import { readPublishedLesson } from "./get-lesson.use-case";

export type AnswerQuizRequest = {
  readonly dojoId: DojoId;
  readonly number: LessonNumber;
  readonly blockId: string;
  /** From 0. */
  readonly option: number;
};

/** Corrects the learner's pick of a quiz option and records it in the lesson's progress. */
export const answerQuiz = Effect.fn("answerQuiz")(function* (request: AnswerQuizRequest) {
  const { lesson } = yield* readPublishedLesson(request);
  const quiz = lesson.blocks.find(
    (block): block is QuizBlock => block._tag === "QuizBlock" && block.id === request.blockId,
  );
  if (quiz === undefined || request.option >= quiz.options.length)
    return yield* new QuizOptionNotFoundException({
      blockId: request.blockId,
      option: request.option,
    });
  const result = yield* (yield* LessonProgressRepository).update(
    request.dojoId,
    request.number,
    (progress) => progress.answerQuiz(quiz.id, request.option, quiz),
  );
  if (Option.isNone(result)) return yield* new LessonNotFoundException();
  return result.value;
});
