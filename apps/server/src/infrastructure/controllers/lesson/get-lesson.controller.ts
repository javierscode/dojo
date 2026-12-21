import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import {
  getLesson,
  type LessonReading,
} from "../../../application/use-cases/lesson/get-lesson.use-case";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";
import { blockView } from "../../../domain/services/block-view.service";

export const getLessonController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonFileRepository | LessonProgressRepository | ReferenceRepository
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(getLesson),
    Effect.map((reading) => ({ status: 200, body: toLessonDto(reading) })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: "InvalidRequest" } satisfies Api.InvalidRequestErrorDto,
        }),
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
      LessonUnreadableException: () =>
        Effect.logError("lesson.get found a published lesson that breaks its rules").pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
      InfrastructureException: (error) =>
        Effect.logError("lesson.get failed", error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: "InternalError" } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  );

const decodeRequest = Schema.decodeUnknownEffect(Api.GetLessonRequestDto);

function toLessonDto({ number, lesson, progress }: LessonReading): Api.LessonDto {
  const { frontmatter } = lesson;
  return {
    number,
    title: frontmatter.title,
    objective: frontmatter.objective,
    duration: frontmatter.duration,
    primarySource: { title: frontmatter.primarySource.title, url: frontmatter.primarySource.url },
    finished: progress.finished,
    blocks: lesson.blocks.map((block) => blockView(block, progress)),
    feedback: Option.match(progress.feedback, {
      onNone: () => null,
      onSome: (feedback) => feedback.items,
    }),
  };
}
