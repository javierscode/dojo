import type * as Api from "@dojo/api-schema";
import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";
import type { Invoke } from "../../ipc-transport";
import { layer } from "./ipc-lesson.repository";
import { lessonRepositoryConformance, type MainState } from "./lesson.repository.conformance";

lessonRepositoryConformance((main: MainState) => layer(stubMain(main)));

describe("IpcLessonRepository", () => {
  describe("given main answers with a lesson that breaks the DTO", () => {
    it.effect("should fail to list the lessons", () =>
      Effect.gen(function* () {
        // Given
        const invoke: Invoke = async () => ({ status: 200, body: [{ number: 0 }] });
        const lessons = yield* LessonRepository.pipe(Effect.provide(layer(invoke)));

        // When
        const error = yield* Effect.flip(
          lessons.list(DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f")),
        );

        // Then
        expect(error._tag).toEqual("InfrastructureException");
      }),
    );
  });
});

// Main's side of the channels, answering with the API's DTOs.
function stubMain(main: MainState): Invoke {
  return async (channel, body) => {
    switch (channel) {
      case "lesson.list": {
        const { dojoId } = body as Api.ListLessonsRequestDto;
        const lessons: ReadonlyArray<Api.LessonSummaryDto> = main.lessons?.get(dojoId) ?? [];
        return { status: 200, body: lessons };
      }
      case "lesson.get": {
        const { dojoId, number } = body as Api.GetLessonRequestDto;
        const lesson: Api.LessonDto | undefined = main.published
          ?.get(dojoId)
          ?.find((candidate) => candidate.number === number);
        return lesson === undefined
          ? { status: 404, body: { _tag: "LessonNotFound" } satisfies Api.LessonNotFoundErrorDto }
          : { status: 200, body: lesson };
      }
      default:
        return { status: 500, body: { _tag: "InternalError" } satisfies Api.InternalErrorDto };
    }
  };
}
