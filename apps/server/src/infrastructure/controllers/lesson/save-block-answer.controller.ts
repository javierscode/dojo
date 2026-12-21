import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import { saveBlockAnswer } from "../../../application/use-cases/lesson/save-block-answer.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

export const saveBlockAnswerController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonFileRepository | LessonProgressRepository | ReferenceRepository
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(saveBlockAnswer),
    Effect.as({ status: 200, body: {} }),
    Effect.catchTags({
      SchemaError: invalidRequest,
      CustomBlockNotFoundException: invalidRequest,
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
      BlockNotAnswerableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "BlockNotAnswerable" } satisfies Api.BlockNotAnswerableErrorDto,
        }),
      LessonFinishedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "LessonFinished" } satisfies Api.LessonFinishedErrorDto,
        }),
      LessonUnreadableException: () =>
        Effect.logError(
          "lesson.saveBlockAnswer found a published lesson that breaks its rules",
        ).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
      InfrastructureException: (error) =>
        Effect.logError("lesson.saveBlockAnswer failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.SaveBlockAnswerRequestDto);

function invalidRequest() {
  return Effect.succeed({
    status: 400,
    body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
  });
}
