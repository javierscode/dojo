import { DojoId, LessonNumber } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import type { Lesson } from "../entities/lesson.entity";
import type { LessonSummary } from "../entities/lesson-summary.entity";
import type { QuizResult } from "../entities/quiz-result.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";
import type { LessonNotFoundException } from "../exceptions/lesson-not-found.exception";

/** A pick of the quiz's `option`, numbered from 0. */
export const AnswerQuizInput = Schema.Struct({
  dojoId: DojoId,
  number: LessonNumber,
  blockId: Schema.String,
  option: Schema.Int,
});
export type AnswerQuizInput = typeof AnswerQuizInput.Type;

/** The Dojo's lessons, as main reads them. */
export class LessonRepository extends Context.Service<
  LessonRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonSummary>, InfrastructureException>;
    /** A published lesson. */
    readonly get: (
      dojoId: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Lesson, LessonNotFoundException | InfrastructureException>;
    /** Main corrects the pick and records it. */
    readonly answerQuiz: (
      input: AnswerQuizInput,
    ) => Effect.Effect<QuizResult, InfrastructureException>;
  }
>()("client/domain/repositories/LessonRepository") {}
