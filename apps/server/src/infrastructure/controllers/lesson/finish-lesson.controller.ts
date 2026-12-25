import * as Api from '@dojo/api-schema'
import { Effect, Schema } from 'effect'

import type { SessionSupervisor } from '@/application/supervisors/session/session.supervisor'
import { finishLesson } from '@/application/use-cases/lesson/finish-lesson.use-case'
import type { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { LessonFileRepository } from '@/domain/repositories/lesson-file.repository'
import type { LessonProgressRepository } from '@/domain/repositories/lesson-progress.repository'
import type { ReferenceRepository } from '@/domain/repositories/reference.repository'

export const finishLessonController = (
  input: unknown,
): Effect.Effect<
  { status: number; body: unknown },
  never,
  | DojoRepository
  | LessonFileRepository
  | LessonProgressRepository
  | ReferenceRepository
  | SessionSupervisor
> =>
  decodeRequest(input).pipe(
    Effect.flatMap(finishLesson),
    Effect.as({ status: 200, body: {} }),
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
      LessonNotFoundException: () =>
        Effect.succeed({
          status: 404,
          body: { _tag: 'LessonNotFound' } satisfies Api.LessonNotFoundErrorDto,
        }),
      DojoArchivedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'DojoArchived' } satisfies Api.DojoArchivedErrorDto,
        }),
      LessonFinishedException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'LessonFinished' } satisfies Api.LessonFinishedErrorDto,
        }),
      LessonUnreadableException: () =>
        Effect.logError('lesson.finish found a published lesson that breaks its rules').pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
      ClaudeCodeUnavailableException: () =>
        Effect.succeed({
          status: 409,
          body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
        }),
      InfrastructureException: (error) =>
        Effect.logError('lesson.finish failed', error.cause).pipe(
          Effect.as({
            status: 500,
            body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto,
          }),
        ),
    }),
  )

const decodeRequest = Schema.decodeUnknownEffect(Api.FinishLessonRequestDto)
