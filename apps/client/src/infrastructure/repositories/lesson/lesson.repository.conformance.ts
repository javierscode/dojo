import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import type * as Layer from "effect/Layer";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";

/** Each Dojo's lessons as main lists them. */
export type MainState = { lessons?: ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>> };

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const PROPOSED: LessonSummary = {
  number: LessonNumber.make(1),
  status: "proposed",
  title: "Ownership",
  objective: "Predict moves",
  duration: 15,
  warmup: null,
};

export const lessonRepositoryConformance = (
  layer: (main: MainState) => Layer.Layer<LessonRepository, unknown>,
): void => {
  describe("LessonRepository", () => {
    describe("given a Dojo with a proposed lesson", () => {
      it.effect("should list it", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const listed = yield* lessons.list(RUST);

          // Then
          expect(listed).toEqual([PROPOSED]);
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      );
    });

    describe("given a Dojo with no lessons", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository;

          // When
          const listed = yield* lessons.list(BREAD);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      );
    });
  });
};
