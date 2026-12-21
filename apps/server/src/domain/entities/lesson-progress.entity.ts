import { LessonNumber } from "@dojo/api-schema";
import { Effect, Option, Record, Schema } from "effect";
import { LessonFinishedException } from "../exceptions/lesson-finished.exception";
import { SessionId } from "../value-objects/session-id.vo";

// Keyed by block id; a key whose block is gone is dropped on republish.
const ByBlock = Schema.Record(Schema.String, Schema.Unknown);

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
  answers: ByBlock,
  uiState: ByBlock,
  quizHistory: ByBlock,
  feedback: Schema.Option(Schema.Unknown),
}) {
  /** A lesson's first publish, with nothing answered yet. */
  static publish(input: { number: LessonNumber; slug: string; sessionId: SessionId }) {
    return new LessonProgress({
      ...input,
      published: true,
      finished: false,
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
}
