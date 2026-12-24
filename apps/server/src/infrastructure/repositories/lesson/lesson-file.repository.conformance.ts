import { DojoId, LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, type Layer, Option } from "effect";
import { LessonFile } from "../../../domain/entities/lesson-file.entity";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");
const BREAD = DojoId.make("9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d");

const FIRST = new LessonFile({
  number: LessonNumber.make(1),
  fileName: "0001-ownership.md",
  text: "---\ntitle: Ownership\n---\n",
});
const RENAMED = new LessonFile({
  number: LessonNumber.make(1),
  fileName: "0001-ownership-rules.md",
  text: "---\ntitle: Ownership rules\n---\n",
});
const SECOND = new LessonFile({
  number: LessonNumber.make(2),
  fileName: "0002-borrowing.md",
  text: "---\ntitle: Borrowing\n---\n",
});
const TENTH = new LessonFile({
  number: LessonNumber.make(10),
  fileName: "0010-lifetimes.md",
  text: "half a draft",
});

/** `seed` puts a lesson in the Dojo's `lessons/`, under its file name. */
export const lessonFileRepositoryConformance = <R>(
  layer: Layer.Layer<LessonFileRepository | R, unknown>,
  seed: (dojoId: DojoId, lesson: LessonFile) => Effect.Effect<void, never, R>,
): void => {
  describe("LessonFileRepository", () => {
    describe("given a Dojo with lessons written out of order", () => {
      it.effect("should list them by number, drafts included", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;
          yield* seed(RUST, TENTH);
          yield* seed(RUST, FIRST);
          yield* seed(RUST, SECOND);

          // When
          const listed = yield* lessons.list(RUST);

          // Then
          expect(listed).toEqual([FIRST, SECOND, TENTH]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given another Dojo with lessons", () => {
      it.effect("should list none of them", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;
          yield* seed(BREAD, FIRST);

          // When
          const listed = yield* lessons.list(RUST);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo with a lesson by that name", () => {
      it.effect("should get it", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;
          yield* seed(RUST, FIRST);
          yield* seed(RUST, SECOND);
          yield* seed(BREAD, TENTH);

          // When
          const found = yield* lessons.get(RUST, "0002-borrowing.md");

          // Then
          expect(found).toEqual(Option.some(SECOND));
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given two files for one lesson, after its slug was renamed", () => {
      it.effect("should get the one by that name, though the other sorts first", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;
          yield* seed(RUST, RENAMED);
          yield* seed(RUST, FIRST);

          // When
          const found = yield* lessons.get(RUST, "0001-ownership.md");

          // Then
          expect(found).toEqual(Option.some(FIRST));
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given no lesson by that name in the Dojo", () => {
      it.effect("should get none", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;
          yield* seed(RUST, FIRST);
          yield* seed(BREAD, TENTH);

          // When
          const found = yield* lessons.get(RUST, "0010-lifetimes.md");

          // Then
          expect(found).toEqual(Option.none());
        }).pipe(Effect.provide(layer)),
      );
    });

    describe("given a Dojo without lessons", () => {
      it.effect("should list none", () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonFileRepository;

          // When
          const listed = yield* lessons.list(RUST);

          // Then
          expect(listed).toEqual([]);
        }).pipe(Effect.provide(layer)),
      );
    });
  });
};
