import { LessonNumber, SessionId, Verdict } from "@dojo/api-schema";
import { type DateTime, Effect, Option, Record, Schema } from "effect";
import { AnswerFrozenException } from "@/domain/exceptions/answer-frozen.exception";
import { BlockNotAnswerableException } from "@/domain/exceptions/block-not-answerable.exception";
import { LessonFinishedException } from "@/domain/exceptions/lesson-finished.exception";
import { LessonNotFinishedException } from "@/domain/exceptions/lesson-not-finished.exception";
import { NothingWrittenYetException } from "@/domain/exceptions/nothing-written-yet.exception";
import { OptionAlreadyPickedException } from "@/domain/exceptions/option-already-picked.exception";
import { QuizAlreadyDoneException } from "@/domain/exceptions/quiz-already-done.exception";
import type { BlockId } from "@/domain/value-objects/block-id.vo";
import type { CustomBlock, QuizBlock, QuizReveal } from "./block.entity";

/** What the learner wrote in a freeform block, frozen once they revealed its solution. */
export const FreeformAnswer = Schema.Struct({ text: Schema.String, revealed: Schema.Boolean });
export type FreeformAnswer = typeof FreeformAnswer.Type;

/** What a `custom` block marked `answer` recorded: any JSON value it sent. */
export const CustomAnswer = Schema.Struct({ value: Schema.Json });
export type CustomAnswer = typeof CustomAnswer.Type;

/** A block's answer, told apart by its shape, which the progress file keeps as it is. */
export const BlockAnswer = Schema.Union([FreeformAnswer, CustomAnswer]);
export type BlockAnswer = typeof BlockAnswer.Type;

/** A `custom` block's UI state, such as its active tab: any JSON value it sent. */
export const BlockState = Schema.Json;
export type BlockState = typeof BlockState.Type;

/** Every option the learner picked, from 0; how the quiz ended comes from the quiz itself. */
export const QuizAttempts = Schema.Struct({ picks: Schema.Array(Schema.Int) });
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
  // Both keyed by block id; a key whose block is gone is dropped on republish.
  answers: Schema.Record(Schema.String, BlockAnswer),
  uiState: Schema.Record(Schema.String, BlockState),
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
    const picked = this.quizHistory[blockId]?.picks ?? [];
    if (quiz.outcome(picked) !== null)
      return Effect.fail(new QuizAlreadyDoneException({ blockId }));
    if (picked.includes(option))
      return Effect.fail(new OptionAlreadyPickedException({ blockId, option }));
    const picks = [...picked, option];
    return Effect.succeed({
      progress: new LessonProgress({
        ...this,
        quizHistory: { ...this.quizHistory, [blockId]: { picks } },
      }),
      result: {
        correct: quiz.options[option]?.correct === true,
        attemptsLeft: quiz.attemptsLeft(picks),
        reveal: quiz.outcome(picks) === null ? Option.none() : Option.some(quiz.reveal()),
      },
    });
  }

  /** Replaces what the learner wrote in the freeform block `blockId`. */
  answer(
    blockId: BlockId,
    text: string,
  ): Effect.Effect<LessonProgress, AnswerFrozenException | LessonFinishedException> {
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    if (this.freeformAnswerOf(blockId)?.revealed === true)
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
    const answer = this.freeformAnswerOf(blockId);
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

  /** Replaces the answer `block` recorded; null clears it. */
  saveBlockAnswer(
    block: CustomBlock,
    value: Schema.Json,
  ): Effect.Effect<LessonProgress, BlockNotAnswerableException | LessonFinishedException> {
    if (!block.answer) return Effect.fail(new BlockNotAnswerableException({ blockId: block.id }));
    if (this.finished) return Effect.fail(new LessonFinishedException({ number: this.number }));
    const { [block.id]: _replaced, ...others } = this.answers;
    return Effect.succeed(
      new LessonProgress({
        ...this,
        answers: value === null ? others : { ...others, [block.id]: { value } },
      }),
    );
  }

  /** Replaces the custom block's UI state, which a finished lesson still keeps; null clears it. */
  saveBlockState(blockId: BlockId, value: BlockState): LessonProgress {
    const { [blockId]: _replaced, ...others } = this.uiState;
    return new LessonProgress({
      ...this,
      uiState: value === null ? others : { ...others, [blockId]: value },
    });
  }

  /** What the learner wrote in the freeform block `blockId`, if anything. */
  freeformAnswerOf(blockId: string): FreeformAnswer | undefined {
    const answer = this.answers[blockId];
    return answer !== undefined && "text" in answer ? answer : undefined;
  }

  /** The answer the custom block `blockId` recorded, if any. */
  customAnswerOf(blockId: string): CustomAnswer | undefined {
    const answer = this.answers[blockId];
    return answer !== undefined && "value" in answer ? answer : undefined;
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
