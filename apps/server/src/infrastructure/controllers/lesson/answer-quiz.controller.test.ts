import { DojoId } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Layer, Ref } from "effect";
import * as DojoMother from "../../../domain/entities/dojo.mother";
import type { LessonFile } from "../../../domain/entities/lesson-file.entity";
import * as LessonFileMother from "../../../domain/entities/lesson-file.mother";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import * as LessonProgressMother from "../../../domain/entities/lesson-progress.mother";
import * as InMemoryDojoRepository from "../../repositories/dojo/in-memory-dojo.repository";
import * as InMemoryReferenceRepository from "../../repositories/files/in-memory-reference.repository";
import * as InMemoryLessonFileRepository from "../../repositories/lesson/in-memory-lesson-file.repository";
import * as InMemoryLessonProgressRepository from "../../repositories/lesson/in-memory-lesson-progress.repository";
import { answerQuizController } from "./answer-quiz.controller";

const RUST = DojoId.make("0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f");

// w1 has three options, the first one correct and the only one explained.
const TWO_ATTEMPTS = LessonFileMother.create({
  text: LessonFileMother.EXAMPLE.replace("attempts: 1", "attempts: 2"),
});

const REVEAL = {
  correctOption: 0,
  explanations: [{ option: 0, text: "String is not Copy, so the value moves." }],
  explanation: null,
};

describe("answerQuizController", () => {
  describe("given a valid request for an untouched quiz with two attempts", () => {
    it.effect("should record a wrong pick and reveal nothing", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([TWO_ATTEMPTS], [LessonProgressMother.create()]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 1,
        });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { correct: false, attemptsLeft: 1, reveal: null },
        });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ quizHistory: { w1: { picks: [1], outcome: null } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a quiz with one wrong pick and one attempt left", () => {
    it.effect("should record a right pick as got it and reveal the answer", () =>
      Effect.gen(function* () {
        // Given
        yield* seed(
          [TWO_ATTEMPTS],
          [LessonProgressMother.create({ quizHistory: { w1: { picks: [1], outcome: null } } })],
        );

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 0,
        });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { correct: true, attemptsLeft: 1, reveal: REVEAL },
        });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({
            quizHistory: { w1: { picks: [1, 0], outcome: "got-it" } },
          }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );

    it.effect("should fail to record the same wrong pick again", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1], outcome: null } },
        });
        yield* seed([TWO_ATTEMPTS], [progress]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 1,
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "OptionAlreadyPicked" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an untouched quiz with one attempt", () => {
    it.effect("should record a wrong pick as missed and reveal the answer", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([LessonFileMother.create()], [LessonProgressMother.create()]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 2,
        });

        // Then
        expect(response).toEqual({
          status: 200,
          body: { correct: false, attemptsLeft: 0, reveal: REVEAL },
        });
        expect(yield* storedProgress()).toEqual([
          LessonProgressMother.create({ quizHistory: { w1: { picks: [2], outcome: "missed" } } }),
        ]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a quiz already got", () => {
    it.effect("should fail to record another pick", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1, 0], outcome: "got-it" } },
        });
        yield* seed([TWO_ATTEMPTS], [progress]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 2,
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "QuizAlreadyDone" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to record a pick", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });
        yield* seed([TWO_ATTEMPTS], [progress]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 0,
        });

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: "LessonFinished" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given an option the quiz doesn't have", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();
        yield* seed([TWO_ATTEMPTS], [progress]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 7,
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
        expect(yield* storedProgress()).toEqual([progress]);
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a block that isn't a quiz", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([TWO_ATTEMPTS], [LessonProgressMother.create()]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "f1",
          option: 0,
        });

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: "InvalidRequest" } });
      }).pipe(Effect.provide(fakes())),
    );
  });

  describe("given a negative option", () => {
    it.effect("should fail as an invalid request", () =>
      Effect.gen(function* () {
        // Given
        yield* seed([TWO_ATTEMPTS], [LessonProgressMother.create()]);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: -1,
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
        yield* seed([TWO_ATTEMPTS], []);

        // When
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 0,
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
        const response = yield* answerQuizController({
          dojoId: RUST,
          number: 1,
          blockId: "w1",
          option: 0,
        });

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: "InternalError" } });
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryDojoRepository.layer,
            InMemoryLessonFileRepository.layer,
            InMemoryLessonProgressRepository.layerFailing,
            InMemoryReferenceRepository.layer,
          ),
        ),
      ),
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
