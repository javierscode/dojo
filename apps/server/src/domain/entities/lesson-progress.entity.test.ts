import { LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Option } from "effect";
import { LessonFinishedException } from "../exceptions/lesson-finished.exception";
import { OptionAlreadyPickedException } from "../exceptions/option-already-picked.exception";
import { QuizAlreadyDoneException } from "../exceptions/quiz-already-done.exception";
import { BlockId } from "../value-objects/block-id.vo";
import { QuizBlock } from "./block.entity";
import * as LessonProgressMother from "./lesson-progress.mother";

const W1 = BlockId.make("w1");

const MOVES = new QuizBlock({
  id: W1,
  warmup: false,
  question: "What does `let b = a;` do to a `String` named `a`?",
  attempts: 2,
  options: [
    {
      text: "Moves it, so `a` is invalid",
      correct: true,
      explanation: Option.some("String is not Copy, so the value moves."),
    },
    {
      text: "Copies it, so both stay valid",
      correct: false,
      explanation: Option.some("Only Copy types are copied."),
    },
    { text: "Borrows it until `b` drops", correct: false, explanation: Option.none() },
  ],
  explanation: Option.some("Assignment moves unless the type is Copy."),
});

const REVEAL = {
  correctOption: 0,
  explanations: [
    { option: 0, text: "String is not Copy, so the value moves." },
    { option: 1, text: "Only Copy types are copied." },
  ],
  explanation: Option.some("Assignment moves unless the type is Copy."),
};

describe("LessonProgress", () => {
  describe("given a published lesson with answers", () => {
    it.effect("should republish it keeping what its remaining blocks hold", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { w1: { picks: [0] }, f1: { text: "s.len()" } },
          uiState: { w1: { open: true }, order: { tab: 2 } },
          quizHistory: { w1: { picks: [0], outcome: "got-it" } },
        });

        // When
        const republished = yield* progress.republish("ownership-and-borrowing", new Set(["w1"]));

        // Then
        expect(republished).toEqual(
          LessonProgressMother.create({
            slug: "ownership-and-borrowing",
            answers: { w1: { picks: [0] } },
            uiState: { w1: { open: true } },
            quizHistory: { w1: { picks: [0], outcome: "got-it" } },
          }),
        );
      }),
    );
  });

  describe("given an untouched quiz with two attempts", () => {
    it.effect("should record a wrong pick and reveal nothing", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();

        // When
        const answered = yield* progress.answerQuiz(W1, 1, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [1], outcome: null } },
          }),
          result: { correct: false, attemptsLeft: 1, reveal: Option.none() },
        });
      }),
    );

    it.effect("should record a right pick as got it and reveal the answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();

        // When
        const answered = yield* progress.answerQuiz(W1, 0, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [0], outcome: "got-it" } },
          }),
          result: { correct: true, attemptsLeft: 2, reveal: Option.some(REVEAL) },
        });
      }),
    );
  });

  describe("given a quiz with one wrong pick and one attempt left", () => {
    it.effect("should record a right pick as got it, keeping the attempt", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1], outcome: null } },
        });

        // When
        const answered = yield* progress.answerQuiz(W1, 0, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [1, 0], outcome: "got-it" } },
          }),
          result: { correct: true, attemptsLeft: 1, reveal: Option.some(REVEAL) },
        });
      }),
    );

    it.effect("should record another wrong pick as missed and reveal the answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1], outcome: null } },
        });

        // When
        const answered = yield* progress.answerQuiz(W1, 2, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [1, 2], outcome: "missed" } },
          }),
          result: { correct: false, attemptsLeft: 0, reveal: Option.some(REVEAL) },
        });
      }),
    );

    it.effect("should fail to record the same wrong pick again", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1], outcome: null } },
        });

        // When
        const error = yield* Effect.flip(progress.answerQuiz(W1, 1, MOVES));

        // Then
        expect(error).toEqual(new OptionAlreadyPickedException({ blockId: W1, option: 1 }));
      }),
    );
  });

  describe("given a quiz already got", () => {
    it.effect("should fail to record another pick", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [0], outcome: "got-it" } },
        });

        // When
        const error = yield* Effect.flip(progress.answerQuiz(W1, 1, MOVES));

        // Then
        expect(error).toEqual(new QuizAlreadyDoneException({ blockId: W1 }));
      }),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to record a pick", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });

        // When
        const error = yield* Effect.flip(progress.answerQuiz(W1, 0, MOVES));

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );

    it.effect("should fail to republish it", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });

        // When
        const error = yield* Effect.flip(progress.republish("ownership", new Set(["w1"])));

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );
  });
});
