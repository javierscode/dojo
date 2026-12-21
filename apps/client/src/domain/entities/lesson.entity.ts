import { LessonNumber, SessionId, Verdict, WebUrl } from "@dojo/api-schema";
import * as Schema from "effect/Schema";

/** Markdown, with GFM, math and Mermaid diagrams. */
export const ProseBlock = Schema.TaggedStruct("Prose", { markdown: Schema.String });
export type ProseBlock = typeof ProseBlock.Type;

export const CodeBlock = Schema.TaggedStruct("Code", {
  language: Schema.String,
  code: Schema.String,
});
export type CodeBlock = typeof CodeBlock.Type;

/** A finished quiz's answer: the correct option, each option's explanation and the general one. */
export const QuizReveal = Schema.Struct({
  correctOption: Schema.Int,
  explanations: Schema.Array(Schema.Struct({ option: Schema.Int, text: Schema.String })),
  explanation: Schema.NullOr(Schema.String),
});
export type QuizReveal = typeof QuizReveal.Type;

/**
 * Its options carry only their text, and `reveal` stays null, until the learner is right or out
 * of attempts. `picks` are the options chosen, from 0, in order.
 */
export const QuizBlock = Schema.TaggedStruct("Quiz", {
  id: Schema.String,
  warmup: Schema.Boolean,
  question: Schema.String,
  attempts: Schema.Int,
  options: Schema.Array(Schema.Struct({ text: Schema.String })),
  picks: Schema.Array(Schema.Int),
  reveal: Schema.NullOr(QuizReveal),
});
export type QuizBlock = typeof QuizBlock.Type;

/**
 * `answer` is what main holds of the learner's writing, empty until they write; `solution` stays
 * null until they reveal it, which freezes the answer.
 */
export const FreeformBlock = Schema.TaggedStruct("Freeform", {
  id: Schema.String,
  warmup: Schema.Boolean,
  mode: Schema.Literals(["recall", "write", "code"]),
  language: Schema.NullOr(Schema.String),
  prompt: Schema.String,
  answer: Schema.String,
  solution: Schema.NullOr(Schema.String),
});
export type FreeformBlock = typeof FreeformBlock.Type;

/**
 * `answer` makes it a practice panel; without it, it is a figure. `value` is the answer it
 * recorded and `state` its UI state, each null until it sets one. `version` changes whenever its
 * HTML does, which loads it afresh.
 */
export const CustomBlock = Schema.TaggedStruct("Custom", {
  id: Schema.String,
  answer: Schema.Boolean,
  value: Schema.Json,
  state: Schema.Json,
  version: Schema.String,
});
export type CustomBlock = typeof CustomBlock.Type;

export const LessonBlock = Schema.Union([
  ProseBlock,
  CodeBlock,
  QuizBlock,
  FreeformBlock,
  CustomBlock,
]);
export type LessonBlock = typeof LessonBlock.Type;

/** The tutor's verdict on one block, with what the learner reads under it. */
export const BlockFeedback = Schema.Struct({ verdict: Verdict, comment: Schema.String });
export type BlockFeedback = typeof BlockFeedback.Type;

/**
 * A published lesson, its blocks in order; `duration` is in minutes. `feedback` holds the tutor's
 * verdicts by block id, null until it gives them. `sessionId` is the session that published it,
 * and `closed` says it is no longer the Dojo's live one. Only a closed lesson carries `summary`,
 * the tutor's last message after its feedback, and `addedRecords`, the numbers of the learning
 * records that name this lesson.
 */
export const Lesson = Schema.Struct({
  number: LessonNumber,
  title: Schema.String,
  objective: Schema.String,
  duration: Schema.Int,
  primarySource: Schema.Struct({ title: Schema.String, url: WebUrl }),
  finished: Schema.Boolean,
  blocks: Schema.Array(LessonBlock),
  feedback: Schema.NullOr(Schema.Record(Schema.String, BlockFeedback)),
  /** ISO instant. */
  finishedAt: Schema.NullOr(Schema.String),
  sessionId: SessionId,
  closed: Schema.Boolean,
  summary: Schema.NullOr(Schema.String),
  addedRecords: Schema.Array(Schema.Int),
});
export type Lesson = typeof Lesson.Type;
