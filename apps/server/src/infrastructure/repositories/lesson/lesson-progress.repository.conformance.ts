import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, type Layer, Option } from "effect";
import { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const FIRST = LessonProgressMother.create({
  answers: {
    f1: { text: "fn len(s: &str) -> usize { s.len() }", revealed: true },
    order: { value: [3, 1, 0, 2] },
  },
  uiState: { order: { tab: 1 } },
  quizHistory: { w1: { picks: [2, 0] } },
});
const SECOND = LessonProgressMother.create({
  number: LessonNumber.make(2),
  slug: "borrowing",
  finished: true,
  finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00Z")),
  feedback: Option.some({
    items: { w1: { verdict: "correct", comment: "Yes." } },
    givenAt: DateTime.makeUnsafe("2026-12-20T10:30:00Z"),
  }),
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

    describe("given progress to update", () => {
      it.effect("should save what the update makes of it and give its result", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, TENTH);

          // When
          const result = yield* progress.update(RUST, LessonNumber.make(10), (stored) =>
            Effect.succeed({
              progress: new LessonProgress({ ...stored, uiState: { order: { tab: 2 } } }),
              result: "updated",
            }),
          );

          // Then
          expect({ result, stored: yield* progress.list(RUST) }).toEqual({
            result: Option.some("updated"),
            stored: [LessonProgressMother.create({ ...TENTH, uiState: { order: { tab: 2 } } })],
          });
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should keep both of two updates made at once", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, TENTH);
          const answer = (blockId: string, text: string) =>
            progress.update(RUST, LessonNumber.make(10), (stored) =>
              Effect.succeed({
                progress: new LessonProgress({
                  ...stored,
                  answers: { ...stored.answers, [blockId]: { text, revealed: false } },
                }),
                result: blockId,
              }),
            );

          // When
          yield* Effect.all([answer("f1", "s.len()"), answer("f2", "Moves")], {
            concurrency: "unbounded",
          });

          // Then
          expect(yield* progress.list(RUST)).toEqual([
            LessonProgressMother.create({
              ...TENTH,
              answers: {
                f1: { text: "s.len()", revealed: false },
                f2: { text: "Moves", revealed: false },
              },
            }),
          ]);
        }).pipe(Effect.provide(layer)),
      );

      it.effect("should save nothing when the update fails", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;
          yield* progress.save(RUST, TENTH);

          // When
          const error = yield* Effect.flip(
            progress.update(RUST, LessonNumber.make(10), () => Effect.fail("refused")),
          );

          // Then
          expect({ error, stored: yield* progress.list(RUST) }).toEqual({
            error: "refused",
            stored: [TENTH],
          });
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given no progress to update", () => {
      it.effect("should give none and save nothing", () =>
        Effect.gen(function* () {
          // Given
          const progress = yield* LessonProgressRepository;

          // When
          const result = yield* progress.update(RUST, LessonNumber.make(1), (stored) =>
            Effect.succeed({ progress: stored, result: "updated" }),
          );

          // Then
          expect({ result, stored: yield* progress.list(RUST) }).toEqual({
            result: Option.none(),
            stored: [],
          });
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
