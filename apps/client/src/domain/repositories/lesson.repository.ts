import { BlockValue, DojoId, LessonNumber } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import type * as Effect from 'effect/Effect'
import * as Schema from 'effect/Schema'

import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'
import type { Lesson } from '@/domain/entities/lesson.entity'
import type { QuizResult } from '@/domain/entities/quiz-result.entity'
import type { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import type { LessonNotFoundException } from '@/domain/exceptions/lesson-not-found.exception'

/** A pick of the quiz's `option`, numbered from 0. */
export const AnswerQuizInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  option: Schema.Int,
})
export type AnswerQuizInput = typeof AnswerQuizInput.Type

/** What the learner has written so far in a freeform block, replacing what it held. */
export const AnswerBlockInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  text: Schema.String,
})
export type AnswerBlockInput = typeof AnswerBlockInput.Type

export const RevealSolutionInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
})
export type RevealSolutionInput = typeof RevealSolutionInput.Type

/** The answer a custom block recorded, replacing what it held; null clears it. */
export const SaveBlockAnswerInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  value: BlockValue,
})
export type SaveBlockAnswerInput = typeof SaveBlockAnswerInput.Type

/** A custom block's UI state, replacing what it held; null clears it. */
export const SaveBlockStateInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  value: BlockValue,
})
export type SaveBlockStateInput = typeof SaveBlockStateInput.Type

export const FinishLessonInput = Schema.Struct({ dojoId: DojoId, number: LessonNumber })
export type FinishLessonInput = typeof FinishLessonInput.Type

export const StartNextLessonInput = Schema.Struct({ dojoId: DojoId })
export type StartNextLessonInput = typeof StartNextLessonInput.Type

/** The Dojo's lessons, as main reads them. */
export class LessonRepository extends Context.Service<
  LessonRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonSummary>, InfrastructureException>
    /** A published lesson. */
    readonly get: (
      dojoId: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Lesson, LessonNotFoundException | InfrastructureException>
    /** Main corrects the pick and records it. */
    readonly answerQuiz: (
      input: AnswerQuizInput,
    ) => Effect.Effect<QuizResult, InfrastructureException>
    readonly answerBlock: (input: AnswerBlockInput) => Effect.Effect<void, InfrastructureException>
    /** The block's solution, in Markdown; main freezes its answer. */
    readonly revealSolution: (
      input: RevealSolutionInput,
    ) => Effect.Effect<string, InfrastructureException>
    readonly saveBlockAnswer: (
      input: SaveBlockAnswerInput,
    ) => Effect.Effect<void, InfrastructureException>
    /** Main keeps it even once the lesson is finished. */
    readonly saveBlockState: (
      input: SaveBlockStateInput,
    ) => Effect.Effect<void, InfrastructureException>
    /** Main freezes every answer and sends them to the tutor. */
    readonly finish: (
      input: FinishLessonInput,
    ) => Effect.Effect<void, ClaudeCodeUnavailableException | InfrastructureException>
    /** Main opens a new session for the lesson after the reviewed one, and gives its number. */
    readonly startNext: (
      input: StartNextLessonInput,
    ) => Effect.Effect<LessonNumber, ClaudeCodeUnavailableException | InfrastructureException>
  }
>()('client/domain/repositories/LessonRepository') {}
