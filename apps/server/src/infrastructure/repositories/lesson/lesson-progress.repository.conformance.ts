import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const FIRST = LessonProgressMother.create({
  answers: { w1: { picks: [2, 0] }, f1: { text: "fn len(s: &str) -> usize { s.len() }" } },
  uiState: { order: { tab: 1 } },
  quizHistory: { w1: { picks: [2, 0], outcome: "got-it" } },
});
const SECOND = LessonProgressMother.create({
  number: LessonNumber.make(2),
  slug: "borrowing",
  finished: true,
  feedback: Option.some({ items: { w1: { verdict: "correct", comment: "Yes." } } }),
});
const TENTH = LessonProgressMother.create({ number: LessonNumber.make(10), slug: "lifetimes" });

export const lessonProgressRepositoryConformance = (
  layer: Layer.Layer<LessonProgressRepository, unknown>,
): void => {
  describe("LessonProgressRepository", () => {
    describe("given progress saved out of order", () => {
      it.effect("should list it by number", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, TENTH);
          yield* progress.save(RUST, FIRST);
          yield* progress.save(RUST, SECOND);

          // When
          const listed = yield* progress.list(RUST);

          // Then
          expect(listed).toEqual([FIRST, SECOND, TENTH]);
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should get each by number", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, FIRST);
          yield* progress.save(RUST, SECOND);

          // When
          const found = yield* Effect.all([
            progress.get(RUST, LessonNumber.make(1)),
            progress.get(RUST, LessonNumber.make(2)),
            progress.get(RUST, LessonNumber.make(3)),
          ]);

          // Then
          expect(found).toEqual([Option.some(FIRST), Option.some(SECOND), Option.none()]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given progress saved again under another slug", () => {
      it.effect("should keep only the latest", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, FIRST);
          const renamed = LessonProgressMother.create({ slug: "ownership-and-borrowing" });

          // When
          yield* progress.save(RUST, renamed);

          // Then
          expect(yield* progress.list(RUST)).toEqual([renamed]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given progress in another Dojo", () => {
      it.effect("should list none of it", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(BREAD, FIRST);

          // When
          const listed = yield* progress.list(RUST);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
