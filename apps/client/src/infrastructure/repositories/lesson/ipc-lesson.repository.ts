import * as Api from '@dojo/api-schema'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Schema from 'effect/Schema'

import type { Lesson } from '@/domain/entities/lesson.entity'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { LessonNotFoundException } from '@/domain/exceptions/lesson-not-found.exception'
import { LessonRepository } from '@/domain/repositories/lesson.repository'
import { decode, type Invoke, send, unexpected } from '@/infrastructure/ipc-transport'

export const layer = (invoke: Invoke) =>
  Layer.succeed(
    LessonRepository,
    LessonRepository.of({
      list: (dojoId) =>
        send(invoke, 'lesson.list', { dojoId } satisfies Api.ListLessonsRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Schema.Array(Api.LessonSummaryDto), response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      get: (dojoId, number) =>
        send(invoke, 'lesson.get', { dojoId, number } satisfies Api.GetLessonRequestDto).pipe(
          Effect.flatMap(
            (
              response,
            ): Effect.Effect<Lesson, LessonNotFoundException | InfrastructureException> => {
              if (response.status === 200) return decode(Api.LessonDto, response.body)
              if (response.status === 404 && isLessonNotFound(response.body))
                return Effect.fail(new LessonNotFoundException())
              return Effect.fail(unexpected(response))
            },
          ),
        ),
      // A retried pick could land twice, so a failed invoke is not tried again.
      answerQuiz: (input) =>
        send(invoke, 'lesson.answerQuiz', input satisfies Api.AnswerQuizRequestDto, {
          retry: false,
        }).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? decode(Api.QuizResultDto, response.body)
              : Effect.fail(unexpected(response)),
          ),
        ),
      answerBlock: (input) =>
        send(invoke, 'lesson.answerBlock', input satisfies Api.AnswerBlockRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
      revealSolution: (input) =>
        send(invoke, 'lesson.revealSolution', input satisfies Api.RevealSolutionRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? Effect.map(decode(Api.SolutionDto, response.body), (body) => body.solution)
              : Effect.fail(unexpected(response)),
          ),
        ),
      saveBlockAnswer: (input) =>
        send(invoke, 'lesson.saveBlockAnswer', input satisfies Api.SaveBlockAnswerRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
      saveBlockState: (input) =>
        send(invoke, 'lesson.saveBlockState', input satisfies Api.SaveBlockStateRequestDto).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
      // A retry after a finish that landed would be refused as finished twice.
      finish: (input) =>
        send(invoke, 'lesson.finish', input satisfies Api.FinishLessonRequestDto, {
          retry: false,
          // Main may reopen the session first, on whichever Claude CLI it finds.
          timeout: '30 seconds',
        }).pipe(
          Effect.flatMap((response) =>
            response.status === 200 ? Effect.void : Effect.fail(unexpected(response)),
          ),
        ),
      // A retry after a start that landed would be refused, its lesson no longer the live one.
      startNext: (input) =>
        send(invoke, 'lesson.startNext', input satisfies Api.StartNextLessonRequestDto, {
          retry: false,
          // Main opens the next session first, on whichever Claude CLI it finds.
          timeout: '30 seconds',
        }).pipe(
          Effect.flatMap((response) =>
            response.status === 200
              ? Effect.map(decode(Api.NextLessonDto, response.body), (body) => body.number)
              : Effect.fail(unexpected(response)),
          ),
        ),
    }),
  )

const isLessonNotFound = Schema.is(Api.LessonNotFoundErrorDto)
