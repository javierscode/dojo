import { LessonNumber } from "@dojo/api-schema";
import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect, Option } from "effect";
import { AnswerFrozenException } from "@/domain/exceptions/answer-frozen.exception";
import { LessonFinishedException } from "@/domain/exceptions/lesson-finished.exception";
import { LessonNotFinishedException } from "@/domain/exceptions/lesson-not-finished.exception";
import { NothingWrittenYetException } from "@/domain/exceptions/nothing-written-yet.exception";
import { OptionAlreadyPickedException } from "@/domain/exceptions/option-already-picked.exception";
import { QuizAlreadyDoneException } from "@/domain/exceptions/quiz-already-done.exception";
import { BlockId } from "@/domain/value-objects/block-id.vo";
import { QuizBlock } from "./block.entity";
import * as LessonProgressMother from "./lesson-progress.mother";

const W1 = BlockId.make("w1");
const F1 = BlockId.make("f1");

const LEN = "fn len(s: &str) -> usize { s.len() }";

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
          answers: {
            f1: { text: "s.len()", revealed: false },
            f2: { text: "Moves", revealed: true },
          },
          uiState: { w1: { open: true }, order: { tab: 2 } },
          quizHistory: { w1: { picks: [0] } },
        });

        // When
        const republished = yield* progress.republish(
          "ownership-and-borrowing",
          new Set(["w1", "f1"]),
        );

        // Then
        expect(republished).toEqual(
          LessonProgressMother.create({
            slug: "ownership-and-borrowing",
            answers: { f1: { text: "s.len()", revealed: false } },
            uiState: { w1: { open: true } },
            quizHistory: { w1: { picks: [0] } },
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
            quizHistory: { w1: { picks: [1] } },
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
            quizHistory: { w1: { picks: [0] } },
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
          quizHistory: { w1: { picks: [1] } },
        });

        // When
        const answered = yield* progress.answerQuiz(W1, 0, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [1, 0] } },
          }),
          result: { correct: true, attemptsLeft: 1, reveal: Option.some(REVEAL) },
        });
      }),
    );

    it.effect("should record another wrong pick as missed and reveal the answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1] } },
        });

        // When
        const answered = yield* progress.answerQuiz(W1, 2, MOVES);

        // Then
        expect(answered).toEqual({
          progress: LessonProgressMother.create({
            quizHistory: { w1: { picks: [1, 2] } },
          }),
          result: { correct: false, attemptsLeft: 0, reveal: Option.some(REVEAL) },
        });
      }),
    );

    it.effect("should fail to record the same wrong pick again", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          quizHistory: { w1: { picks: [1] } },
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
          quizHistory: { w1: { picks: [0] } },
        });

        // When
        const error = yield* Effect.flip(progress.answerQuiz(W1, 1, MOVES));

        // Then
        expect(error).toEqual(new QuizAlreadyDoneException({ blockId: W1 }));
      }),
    );
  });

  describe("given a wrong pick on a quiz republished with that option as its key", () => {
    it.effect("should fail to record another pick, as the quiz is got", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ quizHistory: { w1: { picks: [1] } } });

        // When
        const error = yield* Effect.flip(progress.answerQuiz(W1, 2, keyedOn(1)));

        // Then
        expect(error).toEqual(new QuizAlreadyDoneException({ blockId: W1 }));
      }),
    );
  });

  describe("given a wrong pick on a quiz republished with one attempt", () => {
    it.effect("should fail to record another pick, as the quiz is missed", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ quizHistory: { w1: { picks: [1] } } });

        // When
        const error = yield* Effect.flip(
          progress.answerQuiz(W1, 0, new QuizBlock({ ...MOVES, attempts: 1 })),
        );

        // Then
        expect(error).toEqual(new QuizAlreadyDoneException({ blockId: W1 }));
      }),
    );
  });

  describe("given a right pick on a quiz republished with another key", () => {
    it.effect("should record a pick of the new key as got it", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ quizHistory: { w1: { picks: [0] } } });

        // When
        const answered = yield* progress.answerQuiz(W1, 1, keyedOn(1));

        // Then
        expect(answered.result).toEqual({
          correct: true,
          attemptsLeft: 1,
          reveal: Option.some({ ...REVEAL, correctOption: 1 }),
        });
      }),
    );
  });

  describe("given an untouched freeform block", () => {
    it.effect("should save what the learner wrote", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();

        // When
        const answered = yield* progress.answer(F1, LEN);

        // Then
        expect(answered).toEqual(
          LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: false } } }),
        );
      }),
    );

    it.effect("should fail to reveal its solution", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();

        // When
        const error = yield* Effect.flip(progress.revealSolution(F1));

        // Then
        expect(error).toEqual(new NothingWrittenYetException({ blockId: F1 }));
      }),
    );
  });

  describe("given a freeform block holding only blank space", () => {
    it.effect("should fail to reveal its solution", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { f1: { text: "  \n ", revealed: false } },
        });

        // When
        const error = yield* Effect.flip(progress.revealSolution(F1));

        // Then
        expect(error).toEqual(new NothingWrittenYetException({ blockId: F1 }));
      }),
    );
  });

  describe("given a freeform block with an answer", () => {
    it.effect("should replace it with what the learner wrote since", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { f1: { text: "fn len", revealed: false } },
        });

        // When
        const answered = yield* progress.answer(F1, LEN);

        // Then
        expect(answered).toEqual(
          LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: false } } }),
        );
      }),
    );

    it.effect("should reveal its solution, freezing the answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { f1: { text: LEN, revealed: false } },
        });

        // When
        const revealed = yield* progress.revealSolution(F1);

        // Then
        expect(revealed).toEqual(
          LessonProgressMother.create({ answers: { f1: { text: LEN, revealed: true } } }),
        );
      }),
    );
  });

  describe("given a freeform block whose solution was revealed", () => {
    it.effect("should fail to change its answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { f1: { text: LEN, revealed: true } },
        });

        // When
        const error = yield* Effect.flip(progress.answer(F1, "s.len()"));

        // Then
        expect(error).toEqual(new AnswerFrozenException({ blockId: F1 }));
      }),
    );

    it.effect("should reveal it again, changing nothing", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          answers: { f1: { text: LEN, revealed: true } },
        });

        // When
        const revealed = yield* progress.revealSolution(F1);

        // Then
        expect(revealed).toEqual(progress);
      }),
    );
  });

  describe("given a finished lesson", () => {
    it.effect("should fail to save an answer", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({ finished: true });

        // When
        const error = yield* Effect.flip(progress.answer(F1, LEN));

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );

    it.effect("should fail to reveal a solution", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          finished: true,
          answers: { f1: { text: LEN, revealed: false } },
        });

        // When
        const error = yield* Effect.flip(progress.revealSolution(F1));

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );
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

    it.effect("should fail to finish it again", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          finished: true,
          finishedAt: Option.some(FINISHED_AT),
        });

        // When
        const error = yield* Effect.flip(
          progress.finish(DateTime.makeUnsafe("2026-12-21T09:00:00Z")),
        );

        // Then
        expect(error).toEqual(new LessonFinishedException({ number: LessonNumber.make(1) }));
      }),
    );
  });

  describe("given a lesson in progress with answers", () => {
    it.effect("should finish it at the moment given, keeping every answer", () =>
      Effect.gen(function* () {
        // Given
        const answers = { f1: { text: LEN, revealed: false } };
        const quizHistory = { w1: { picks: [1, 0] } };
        const progress = LessonProgressMother.create({ answers, quizHistory });

        // When
        const finished = yield* progress.finish(FINISHED_AT);

        // Then
        expect(finished).toEqual(
          LessonProgressMother.create({
            answers,
            quizHistory,
            finished: true,
            finishedAt: Option.some(DateTime.makeUnsafe("2026-12-20T10:00:00.000Z")),
          }),
        );
      }),
    );
  });

  describe("given a finished lesson without feedback", () => {
    it.effect("should keep the tutor's feedback", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          finished: true,
          finishedAt: Option.some(FINISHED_AT),
        });

        // When
        const reviewed = yield* progress.withFeedback(FEEDBACK);

        // Then
        expect(reviewed).toEqual(
          LessonProgressMother.create({
            finished: true,
            finishedAt: Option.some(FINISHED_AT),
            feedback: Option.some({
              items: {
                w1: { verdict: "correct", comment: "Bien." },
                f1: { verdict: "partial", comment: "Falta el lifetime." },
              },
              givenAt: DateTime.makeUnsafe("2026-12-20T10:30:00.000Z"),
            }),
          }),
        );
      }),
    );
  });

  describe("given a finished lesson with feedback", () => {
    it.effect("should replace it with the new feedback", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create({
          finished: true,
          finishedAt: Option.some(FINISHED_AT),
          feedback: Option.some(FEEDBACK),
        });
        const again = {
          items: { w1: { verdict: "incorrect" as const, comment: "No." } },
          givenAt: DateTime.makeUnsafe("2026-12-20T11:00:00Z"),
        };

        // When
        const reviewed = yield* progress.withFeedback(again);

        // Then
        expect(Option.getOrThrow(reviewed.feedback)).toEqual({
          items: { w1: { verdict: "incorrect", comment: "No." } },
          givenAt: DateTime.makeUnsafe("2026-12-20T11:00:00.000Z"),
        });
      }),
    );
  });

  describe("given a lesson in progress", () => {
    it.effect("should fail to take feedback", () =>
      Effect.gen(function* () {
        // Given
        const progress = LessonProgressMother.create();

        // When
        const error = yield* Effect.flip(progress.withFeedback(FEEDBACK));

        // Then
        expect(error).toEqual(new LessonNotFinishedException({ number: LessonNumber.make(1) }));
      }),
    );
  });
});

const FINISHED_AT = DateTime.makeUnsafe("2026-12-20T10:00:00Z");

const FEEDBACK = {
  items: {
    w1: { verdict: "correct" as const, comment: "Bien." },
    f1: { verdict: "partial" as const, comment: "Falta el lifetime." },
  },
  givenAt: DateTime.makeUnsafe("2026-12-20T10:30:00Z"),
};

function keyedOn(option: number) {
  return new QuizBlock({
    ...MOVES,
    options: MOVES.options.map((each, index) => ({ ...each, correct: index === option })),
  });
}
