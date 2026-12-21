import { LessonNumber, Verdict } from "@dojo/api-schema";
import { type DateTime, Effect, Option, Record, Schema } from "effect";
import { AnswerFrozenException } from "../exceptions/answer-frozen.exception";
import { LessonFinishedException } from "../exceptions/lesson-finished.exception";
import { LessonNotFinishedException } from "../exceptions/lesson-not-finished.exception";
import { NothingWrittenYetException } from "../exceptions/nothing-written-yet.exception";
import { OptionAlreadyPickedException } from "../exceptions/option-already-picked.exception";
import { QuizAlreadyDoneException } from "../exceptions/quiz-already-done.exception";
import type { BlockId } from "../value-objects/block-id.vo";
import { SessionId } from "../value-objects/session-id.vo";
import type { QuizBlock, QuizReveal } from "./block.entity";

// Keyed by block id; a key whose block is gone is dropped on republish.
const ByBlock = Schema.Record(Schema.String, Schema.Unknown);

/** What the learner wrote in a freeform block, frozen once they revealed its solution. */
export const FreeformAnswer = Schema.Struct({ text: Schema.String, revealed: Schema.Boolean });
export type FreeformAnswer = typeof FreeformAnswer.Type;

/** Every option the learner picked, from 0, and how the quiz ended once it has. */
export const QuizAttempts = Schema.Struct({
  picks: Schema.Array(Schema.Int),
  outcome: Schema.NullOr(Schema.Literals(["got-it", "missed"])),
});
export type QuizAttempts = typeof QuizAttempts.Type;

/** The tutor's review of a finished lesson: a verdict and a comment by block id. */
export const Feedback = Schema.Struct({
  items: Schema.Record(Schema.String, Schema.Struct({ verdict: Verdict, comment: Schema.String })),
  givenAt: Schema.DateTimeUtc,
});
export type Feedback = typeof Feedback.Type;

/** A pick's correction: the reveal comes once the quiz is over. */
export type QuizResult = {
  readonly correct: boolean;
  readonly attemptsLeft: number;
  readonly reveal: Option.Option<QuizReveal>;
};

/**
 * What the app keeps about a published lesson: the session that published it, whether the learner
 * finished it, and their answers and UI state by block id. `slug` names its file as the lesson's.
 */
export class LessonProgress extends Schema.Class<LessonProgress, { readonly brand: unique symbol }>(
  "LessonProgress",
)({
  number: LessonNumber,
  slug: Schema.NonEmptyString,
  sessionId: SessionId,
  published: Schema.Boolean,
  finished: Schema.Boolean,
  finishedAt: Schema.Option(Schema.DateTimeUtc),
  answers: Schema.Record(Schema.String, FreeformAnswer),
  uiState: ByBlock,
  quizHistory: Schema.Record(Schema.String, QuizAttempts),
  feedback: Schema.Option(Feedback),
}) {
  /** A lesson's first publish, with nothing answered yet. */
  static publish(input: { number: LessonNumber; slug: string; sessionId: SessionId }) {
    return new LessonProgress({
      ...input,
      published: true,
      finished: false,
      finishedAt: Option.none(),
      answers: {},
      uiState: {},
      quizHistory: {},
      feedback: Option.none(),
    });
  }

  /** Publishes the lesson again with the blocks `ids` names: what a removed block held goes. */
  republish(
    slug: string,
    ids: ReadonlySet<string>,
  ): Effect.Effect<LessonProgress, LessonFinishedException> {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    const kept = Record.filter((_: unknown, id: string) => ids.has(id));
    return Effect.succeed(
      new LessonProgress({
        ...this,
        slug,
        published: true,
        answers: kept(this.answers),
        uiState: kept(this.uiState),
        quizHistory: kept(this.quizHistory),
      }),
    );
  }

  /** Corrects a pick of `quiz`'s option `option`, from 0, and records it. */
  answerQuiz(
    blockId: BlockId,
    option: number,
    quiz: QuizBlock,
  ): Effect.Effect<
    { progress: LessonProgress; result: QuizResult },
    OptionAlreadyPickedException | QuizAlreadyDoneException | LessonFinishedException
  > {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    const attempts = this.quizHistory[blockId] ?? { picks: [], outcome: null };
    if (attempts.outcome !== null) return Effect.fail(new QuizAlreadyDoneException({ blockId }));
    if (attempts.picks.includes(option))
      return Effect.fail(new OptionAlreadyPickedException({ blockId, option }));
    const correct = quiz.options[option]?.correct === true;
    const picks = [...attempts.picks, option];
    // A right pick ends the quiz without spending an attempt.
    const attemptsLeft =
      quiz.attempts - picks.filter((pick) => quiz.options[pick]?.correct !== true).length;
    const outcome = correct ? "got-it" : attemptsLeft === 0 ? "missed" : null;
    return Effect.succeed({
      progress: new LessonProgress({
        ...this,
        quizHistory: { ...this.quizHistory, [blockId]: { picks, outcome } },
      }),
      result: {
        correct,
        attemptsLeft,
        reveal: outcome === null ? Option.none() : Option.some(quiz.reveal()),
      },
    });
  }

  /** Replaces what the learner wrote in the freeform block `blockId`. */
  answer(
    blockId: BlockId,
    text: string,
  ): Effect.Effect<LessonProgress, AnswerFrozenException | LessonFinishedException> {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    if (this.answers[blockId]?.revealed === true)
      return Effect.fail(new AnswerFrozenException({ blockId }));
    return Effect.succeed(
      new LessonProgress({
        ...this,
        answers: { ...this.answers, [blockId]: { text, revealed: false } },
      }),
    );
  }

  /** Reveals the freeform block's solution, which freezes its answer. */
  revealSolution(
    blockId: BlockId,
  ): Effect.Effect<LessonProgress, NothingWrittenYetException | LessonFinishedException> {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    const answer = this.answers[blockId];
    if (answer === undefined || answer.text.trim() === "")
      return Effect.fail(new NothingWrittenYetException({ blockId }));
    if (answer.revealed) return Effect.succeed(this);
    return Effect.succeed(
      new LessonProgress({
        ...this,
        answers: { ...this.answers, [blockId]: { ...answer, revealed: true } },
      }),
    );
  }

  /** Freezes every answer, as the learner finishes the lesson at `now`. */
  finish(now: DateTime.Utc): Effect.Effect<LessonProgress, LessonFinishedException> {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    return Effect.succeed(
      new LessonProgress({ ...this, finished: true, finishedAt: Option.some(now) }),
    );
  }

  /** Replaces the tutor's feedback, which needs the lesson finished. */
  withFeedback(feedback: Feedback): Effect.Effect<LessonProgress, LessonNotFinishedException> {
    if (!this.finished) return Effect.fail(new LessonNotFinishedException({ number: this.number }));
    return Effect.succeed(new LessonProgress({ ...this, feedback: Option.some(feedback) }));
  }
}
