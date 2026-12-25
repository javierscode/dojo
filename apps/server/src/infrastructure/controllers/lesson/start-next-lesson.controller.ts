import * as Api from '@dojo/api-schema'
import { Effect, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { startNextLesson } from '@/application/use-cases/lesson/start-next-lesson.use-case'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { LessonProgressRepository } from '@/domain/repositories/lesson-progress.repository'

export const startNextLessonController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  DojoRepository | LessonProgressRepository | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(startNextLesson),
    Effect.map((next) => ({ status: 200, body: next satisfies Api.NextLessonDto })),
    Effect.catchTags({
      SchemaError: () =>
        Effect.succeed({
          status: 400,
          body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
        }),
      DojoNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: 'DojoNotFound' } satisfies Api.DojoNotFoundErrorDto,
        }),
      LessonNotReviewedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'LessonNotReviewed' } satisfies Api.LessonNotReviewedErrorDto,
        }),
      DojoArchivedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'DojoArchived' } satisfies Api.DojoArchivedErrorDto,
        }),
      TutorStillWorkingException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'TutorStillWorking' } satisfies Api.TutorStillWorkingErrorDto,
        }),
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('lesson.startNext failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const decodeRequest = Schema.decodeUnknownEffect(Api.StartNextLessonRequestDto)
