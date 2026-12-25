import type * as Api from '@dojo/api-schema'
import { DojoId, LessonNumber } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'

import { LessonRepository } from '@/domain/repositories/lesson.repository'
import type { Invoke } from '@/infrastructure/ipc-transport'

import { layer } from './ipc-lesson.repository'
import { lessonRepositoryConformance, type MainState } from './lesson.repository.conformance'

lessonRepositoryConformance((main: MainState) => layer(stubMain(main)))

describe('IpcLessonRepository', () => {
  describe('given main answers with a lesson that breaks the DTO', () => {
    it.effect('should fail to list the lessons', () =>
      Effect.gen(function* () {
        // Given
        const invoke: Invoke = async () => ({ status: 200, body: [{ number: 0 }] })
        const lessons = yield* LessonRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(
          lessons.list(DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')),
        )

        // Then
        expect(error._tag).toEqual('InfrastructureException')
      }),
    )
  })
})

// Main's side of the channels, answering with the API's DTOs and keeping each pick and answer.
function stubMain(main: MainState): Invoke {
  let listed = main.lessons ?? new Map<DojoId, ReadonlyArray<Api.LessonSummaryDto>>()
  let published = main.published ?? new Map<DojoId, ReadonlyArray<Api.LessonDto>>()
  const replaceBlock = (
    dojoId: DojoId,
    number: number,
    blockId: string,
    f: (block: Api.FreeformBlockDto) => Api.FreeformBlockDto,
  ) => {
    published = new Map(published).set(
      dojoId,
      (published.get(dojoId) ?? []).map((lesson) =>
        lesson.number === number
          ? {
              ...lesson,
              blocks: lesson.blocks.map((block) =>
                block._tag === 'Freeform' && block.id === blockId ? f(block) : block,
              ),
            }
          : lesson,
      ),
    )
  }
  const freeformOf = (dojoId: DojoId, number: number, blockId: string) =>
    published
      .get(dojoId)
      ?.find((lesson) => lesson.number === number)
      ?.blocks.find((block) => block._tag === 'Freeform' && block.id === blockId)
  const claudeCodeUnavailable = {
    status: 409,
    body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
  }
  return async (channel, body) => {
    switch (channel) {
      case 'lesson.list': {
        const { dojoId } = body as Api.ListLessonsRequestDto
        const lessons: ReadonlyArray<Api.LessonSummaryDto> = listed.get(dojoId) ?? []
        return { status: 200, body: lessons }
      }
      case 'lesson.get': {
        const { dojoId, number } = body as Api.GetLessonRequestDto
        const lesson: Api.LessonDto | undefined = published
          .get(dojoId)
          ?.find((candidate) => candidate.number === number)
        return lesson === undefined
          ? { status: 404, body: { _tag: 'LessonNotFound' } satisfies Api.LessonNotFoundErrorDto }
          : { status: 200, body: lesson }
      }
      case 'lesson.answerQuiz': {
        const { dojoId, number, blockId, option } = body as Api.AnswerQuizRequestDto
        const lessons = published.get(dojoId) ?? []
        const lesson = lessons.find((candidate) => candidate.number === number)
        const quiz = lesson?.blocks.find((block) => block._tag === 'Quiz' && block.id === blockId)
        const key = main.quizKeys?.get(dojoId)?.get(blockId)
        if (lesson === undefined || quiz?._tag !== 'Quiz' || key === undefined)
          return {
            status: 400,
            body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
          }
        if (quiz.picks.includes(option))
          return {
            status: 409,
            body: { _tag: 'OptionAlreadyPicked' } satisfies Api.OptionAlreadyPickedErrorDto,
          }
        const picks = [...quiz.picks, option]
        const wrong = picks.filter((pick) => pick !== key.correctOption).length
        const over = option === key.correctOption || wrong === quiz.attempts
        const answered = { ...quiz, picks, reveal: over ? key : null }
        published = new Map(published).set(
          dojoId,
          lessons.map((candidate) =>
            candidate === lesson
              ? {
                  ...lesson,
                  blocks: lesson.blocks.map((block) => (block === quiz ? answered : block)),
                }
              : candidate,
          ),
        )
        const result: Api.QuizResultDto = {
          correct: option === key.correctOption,
          attemptsLeft: quiz.attempts - wrong,
          reveal: answered.reveal,
        }
        return { status: 200, body: result }
      }
      case 'lesson.answerBlock': {
        const { dojoId, number, blockId, text } = body as Api.AnswerBlockRequestDto
        if (freeformOf(dojoId, number, blockId) === undefined)
          return {
            status: 400,
            body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
          }
        replaceBlock(dojoId, number, blockId, (block) => ({ ...block, answer: text }))
        return { status: 200, body: {} }
      }
      case 'lesson.revealSolution': {
        const { dojoId, number, blockId } = body as Api.RevealSolutionRequestDto
        const block = freeformOf(dojoId, number, blockId)
        const solution = main.solutions?.get(dojoId)?.get(blockId)
        if (block?._tag !== 'Freeform' || solution === undefined)
          return {
            status: 400,
            body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
          }
        if (block.answer.trim() === '')
          return {
            status: 409,
            body: { _tag: 'NothingWrittenYet' } satisfies Api.NothingWrittenYetErrorDto,
          }
        replaceBlock(dojoId, number, blockId, (block) => ({ ...block, solution }))
        return { status: 200, body: { solution } satisfies Api.SolutionDto }
      }
      case 'lesson.saveBlockAnswer':
      case 'lesson.saveBlockState': {
        const { dojoId, number, blockId, value } = body as Api.SaveBlockAnswerRequestDto
        const lesson = published.get(dojoId)?.find((candidate) => candidate.number === number)
        const block = lesson?.blocks.find(
          (candidate) => candidate._tag === 'Custom' && candidate.id === blockId,
        )
        if (lesson === undefined || block?._tag !== 'Custom')
          return {
            status: 400,
            body: { _tag: 'InvalidRequest' } satisfies Api.InvalidRequestErrorDto,
          }
        const isAnswer = channel === 'lesson.saveBlockAnswer'
        if (isAnswer && !block.answer)
          return {
            status: 409,
            body: { _tag: 'BlockNotAnswerable' } satisfies Api.BlockNotAnswerableErrorDto,
          }
        if (isAnswer && lesson.finished)
          return {
            status: 409,
            body: { _tag: 'LessonFinished' } satisfies Api.LessonFinishedErrorDto,
          }
        const saved = isAnswer ? { ...block, value } : { ...block, state: value }
        published = new Map(published).set(
          dojoId,
          (published.get(dojoId) ?? []).map((candidate) =>
            candidate === lesson
              ? {
                  ...lesson,
                  blocks: lesson.blocks.map((other) => (other === block ? saved : other)),
                }
              : candidate,
          ),
        )
        return { status: 200, body: {} }
      }
      case 'lesson.finish': {
        const { dojoId, number } = body as Api.FinishLessonRequestDto
        const lesson = published.get(dojoId)?.find((candidate) => candidate.number === number)
        if (lesson === undefined)
          return {
            status: 404,
            body: { _tag: 'LessonNotFound' } satisfies Api.LessonNotFoundErrorDto,
          }
        if (lesson.finished)
          return {
            status: 409,
            body: { _tag: 'LessonFinished' } satisfies Api.LessonFinishedErrorDto,
          }
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        published = new Map(published).set(
          dojoId,
          (published.get(dojoId) ?? []).map((candidate) =>
            candidate === lesson ? { ...lesson, finished: true } : candidate,
          ),
        )
        return { status: 200, body: {} }
      }
      case 'lesson.startNext': {
        const { dojoId } = body as Api.StartNextLessonRequestDto
        const last = published.get(dojoId)?.at(-1)
        if (last?.feedback == null)
          return {
            status: 409,
            body: { _tag: 'LessonNotReviewed' } satisfies Api.LessonNotReviewedErrorDto,
          }
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        const number = LessonNumber.make(last.number + 1)
        published = new Map(published).set(
          dojoId,
          (published.get(dojoId) ?? []).map((lesson) =>
            lesson === last ? { ...lesson, closed: true } : lesson,
          ),
        )
        listed = new Map(listed).set(dojoId, [
          ...(listed.get(dojoId) ?? []),
          { number, status: 'agreeing' },
        ])
        return { status: 200, body: { number } satisfies Api.NextLessonDto }
      }
      default:
        return { status: 500, body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto }
    }
  }
}
