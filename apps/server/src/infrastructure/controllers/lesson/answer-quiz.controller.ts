import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import { answerQuiz } from "../../../application/use-cases/lesson/answer-quiz.use-case";
import type { QuizResult } from "../../../domain/entities/lesson-progress.entity";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { quizRevealDto } from "../../../domain/services/block-view.service";

export const answerQuizController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonFileRepository | LessonProgressRepository | ReferenceRepository
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(answerQuiz),
    Effect.map((result) => ({ status: 200, body: toQuizResultDto(result) })),
    Effect.catchTags({
      SchemaError: invalidRequest,
      QuizOptionNotFoundException: invalidRequest,
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: "DojoNotFound" } satisfies Api.DojoNotFoundErrorDto,
        }),
      LessonNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: "LessonNotFound" } satisfies Api.LessonNotFoundErrorDto,
        }),
      OptionAlreadyPickedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "OptionAlreadyPicked" } satisfies Api.OptionAlreadyPickedErrorDto,
        }),
      QuizAlreadyDoneException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "QuizAlreadyDone" } satisfies Api.QuizAlreadyDoneErrorDto,
        }),
      LessonFinishedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "LessonFinished" } satisfies Api.LessonFinishedErrorDto,
        }),
      LessonUnreadableException: () =>
        Effect.logError("lesson.answerQuiz found a published lesson that breaks its rules").pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
      InfrastructureException: (error) =>
        Effect.logError("lesson.answerQuiz failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.AnswerQuizRequestDto);

function invalidRequest() {
  return Effect.succeed({
    status: 400,
    body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
  });
}

function toQuizResultDto(result: QuizResult): Api.QuizResultDto {
  return {
    correct: result.correct,
    attemptsLeft: result.attemptsLeft,
    reveal: Option.getOrNull(Option.map(result.reveal, quizRevealDto)),
  };
}
