import * as Api from "@dojo/api-schema";
import { Effect, Option, Schema } from "effect";
import {
  getLesson,
  type LessonReading,
} from "../../../application/use-cases/lesson/get-lesson.use-case";
import type { Block } from "../../../domain/entities/block.entity";
import type { DojoRepository } from "../../../domain/repositories/dojo.repository";
import type { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";
import type { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import type { ReferenceRepository } from "../../../domain/repositories/reference.repository";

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
    blocks: lesson.blocks.map(toBlockDto),
  };
}

// The answers stay on the server: no option says whether it is correct, and no explanation or
// solution goes out.
function toBlockDto(block: Block): Api.LessonBlockDto {
  switch (block._tag) {
    case "ProseBlock":
      return { _tag: "Prose", markdown: block.markdown };
    case "CodeBlock":
      return { _tag: "Code", language: block.language, code: block.code };
    case "QuizBlock":
      return {
        _tag: "Quiz",
        id: block.id,
        warmup: block.warmup,
        question: block.question,
        attempts: block.attempts,
        options: block.options.map((option) => ({ text: option.text })),
      };
    case "FreeformBlock":
      return {
        _tag: "Freeform",
        id: block.id,
        warmup: block.warmup,
        mode: block.mode,
        language: Option.getOrNull(block.language),
        prompt: block.prompt,
      };
    case "CustomBlock":
      return { _tag: "Custom", id: block.id, answer: block.answer };
  }
}
