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
import { revealSolutionController } from "./reveal-solution.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

const LEN = "fn len(s: &str) -> usize { s.len() }";

describe("revealSolutionController", () => {
  describe("given a valid request for an answered freeform block", () => {
    it.effect("should give its solution and freeze the answer", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [LessonFileMother.create()],
          [LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: false } } })],
        );

        // When
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
        });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { solution: "```rust\nfn len(s: &str) -> usize { s.len() }\n```" },
        });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: true } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an empty freeform block", () => {
    it.effect("should fail to reveal its solution", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();
        yield* seed([LessonFileMother.create()], [progress]);

        // When
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "NothingWrittenYet" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to reveal the solution", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          finished: true,
          answers: { f1: { text: LEN, revealed: false } },
        });
        yield* seed([LessonFileMother.create()], [progress]);

        // When
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "LessonFinished" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a block that isn't a freeform one", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [LessonProgressMother.create()]);

        // When
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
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
        yield* seed([LessonFileMother.create()], []);

        // When
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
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
        const response = yield* revealSolutionController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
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
