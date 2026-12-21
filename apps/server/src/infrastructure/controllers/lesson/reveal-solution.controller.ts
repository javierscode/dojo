import * as Api from "@dojo/api-schema";
import { Effect, Schema } from "effect";
import { revealSolution } from "../../../application/use-cases/lesson/reveal-solution.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

export const revealSolutionController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonFileRepository | LessonProgressRepository | ReferenceRepository
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(revealSolution),
    Effect.map((solution) => ({ status: 200, body: { solution } satisfies Api.SolutionDto })),
    Effect.catchTags({
      SchemaError: invalidRequest,
      FreeformBlockNotFoundException: invalidRequest,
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
      NothingWrittenYetException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "NothingWrittenYet" } satisfies Api.NothingWrittenYetErrorDto,
        }),
      LessonFinishedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: "LessonFinished" } satisfies Api.LessonFinishedErrorDto,
        }),
      LessonUnreadableException: () =>
        Effect.logError(
          "lesson.revealSolution found a published lesson that breaks its rules",
        ).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
      InfrastructureException: (error) =>
        Effect.logError("lesson.revealSolution failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.RevealSolutionRequestDto);

function invalidRequest() {
  return Effect.succeed({
    status: 400,
    body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
  });
}
