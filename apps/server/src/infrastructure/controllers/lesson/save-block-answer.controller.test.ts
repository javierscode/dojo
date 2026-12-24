import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "@/domain/entities/dojo.mother";
import type { LessonFile } from "@/domain/entities/lesson-file.entity";
import * as LessonFileMother from "@/domain/entities/lesson-file.mother";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "@/domain/entities/lesson-progress.mother";
import * as InMemoryDojoRepository from "@/infrastructure/repositories/dojo/in-memory-dojo.repository";
import * as InMemoryReferenceRepository from "@/infrastructure/repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository";
import { saveBlockAnswerController } from "./save-block-answer.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

// The example lesson, whose `order` block records an answer, with a figure after it.
const WITH_FIGURE = LessonFileMother.create({
  text: `${LessonFileMother.EXAMPLE}\n\`\`\`custom id=fig\n<canvas></canvas>\n\`\`\`\n`,
});

describe("saveBlockAnswerController", () => {
  describe("given a valid request for an untouched answer block", () => {
    it.effect("should save the answer", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([WITH_FIGURE], [LessonProgressMother.create()]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: [3, 1, 0, 2],
        });

        // Then
        expect(response).toEqual({ status: 200, body: {} });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ answers: { order: { value: [3, 1, 0, 2] } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an answer block with an answer", () => {
    it.effect("should replace it with the one the block sends now", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [WITH_FIGURE],
          [LessonProgressMother.create({ answers: { order: { value: [0, 1, 2, 3] } } })],
        );

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: { first: 3 },
        });

        // Then
        expect(response).toEqual({ status: 200, body: {} });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ answers: { order: { value: { first: 3 } } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should clear it when the block sends null, keeping the other answers", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [WITH_FIGURE],
          [
            LessonProgressMother.create({
              answers: { f1: { text: "s.len()", revealed: false }, order: { value: [0, 1] } },
            }),
          ],
        );

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: null,
        });

        // Then
        expect(response).toEqual({ status: 200, body: {} });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ answers: { f1: { text: "s.len()", revealed: false } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a figure, which isn't marked answer", () => {
    it.effect("should fail to save an answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();
        yield* seed([WITH_FIGURE], [progress]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "fig",
          value: 1,
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "BlockNotAnswerable" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to save the answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });
        yield* seed([WITH_FIGURE], [progress]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: [3, 1, 0, 2],
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "LessonFinished" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a block that isn't a custom one", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();
        yield* seed([WITH_FIGURE], [progress]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
          value: "s.len()",
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a value over 64 KiB once serialised", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();
        yield* seed([WITH_FIGURE], [progress]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: "x".repeat(64 * 1024),
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a request without a value", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([WITH_FIGURE], [LessonProgressMother.create()]);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a lesson not published yet", () => {
    it.effect("should fail as not found", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([WITH_FIGURE], []);

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: [3, 1, 0, 2],
        });

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: "LessonNotFound" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given the progress cannot be read", () => {
    it.effect("should fail as an internal error", () =>
      Effect.gen(function* () {
        // Given
        yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
          Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
        );

        // When
        const response = yield* saveBlockAnswerController({
          dojoId: RUST,
          number: 1,
          blockId: "order",
          value: [3, 1, 0, 2],
        });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(Effect.provide(failingProgress())),
    );
  });
});

function fakes() {
  return Layer.mergeAll(
    InMemoryDojoRepository.layer,
    InMemoryLessonFileRepository.layer,
    InMemoryLessonProgressRepository.layer,
    InMemoryReferenceRepository.layer,
  );
}

const seed = Effect.fn(function* (
  lessons: ReadonlyArray<LessonFile>,
  progress: ReadonlyArray<LessonProgress>,
) {
  yield* InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
    Ref.set(store.dojos, [DojoMother.create({ id: RUST })]),
  );
  yield* InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(store.lessons, new Map([[RUST, lessons]])),
  );
  yield* InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[RUST, progress]])),
  );
});

const storedProgress = () =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.get(store.progress).pipe(Effect.map((all) => all.get(RUST) ?? [])),
  );

function failingProgress() {
  return Layer.mergeAll(
    InMemoryDojoRepository.layer,
    InMemoryLessonFileRepository.layer,
    InMemoryLessonProgressRepository.layerFailing,
    InMemoryReferenceRepository.layer,
  );
}
