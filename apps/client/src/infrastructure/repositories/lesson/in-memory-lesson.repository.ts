import { type DojoId, LessonNumber } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'
import type {
  CustomBlock,
  FreeformBlock,
  Lesson,
  QuizBlock,
  QuizReveal,
} from '@/domain/entities/lesson.entity'
import type { QuizResult } from '@/domain/entities/quiz-result.entity'
import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { LessonNotFoundException } from '@/domain/exceptions/lesson-not-found.exception'
import {
  type AnswerBlockInput,
  LessonRepository,
  type RevealSolutionInput,
  type SaveBlockAnswerInput,
  type SaveBlockStateInput,
} from '@/domain/repositories/lesson.repository'

/**
 * Each Dojo's lessons as main lists them, its published lessons in full, what main reveals of each
 * quiz and each freeform block's solution by block id, and every freeform answer, custom block
 * answer and custom block state saved, in order; a Dojo absent from a map has none. While
 * `unreadable`, main can't read any lesson's file, as when a tutor's edit breaks it, so it refuses
 * to give, answer or finish a published lesson. While `claudeCodeUnavailable`, no Claude Code on
 * this Mac can run a tutor, so main can neither finish a lesson nor start the next.
 */
export class InMemoryLessonStore extends Context.Service<
  InMemoryLessonStore,
  {
    readonly lessons: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>
    readonly published: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>
    readonly quizKeys: Ref.Ref<ReadonlyMap<DojoId, ReadonlyMap<string, QuizReveal>>>
    readonly solutions: Ref.Ref<ReadonlyMap<DojoId, ReadonlyMap<string, string>>>
    readonly saved: Ref.Ref<ReadonlyArray<AnswerBlockInput>>
    readonly unreadable: Ref.Ref<boolean>
    readonly claudeCodeUnavailable: Ref.Ref<boolean>
    readonly savedAnswers: Ref.Ref<ReadonlyArray<SaveBlockAnswerInput>>
    readonly savedStates: Ref.Ref<ReadonlyArray<SaveBlockStateInput>>
  }
>()('client/infrastructure/repositories/lesson/InMemoryLessonStore') {}

const storeLayer = Layer.effect(
  InMemoryLessonStore,
  Effect.all({
    lessons: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>(new Map()),
    published: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>(new Map()),
    quizKeys: Ref.make<ReadonlyMap<DojoId, ReadonlyMap<string, QuizReveal>>>(new Map()),
    solutions: Ref.make<ReadonlyMap<DojoId, ReadonlyMap<string, string>>>(new Map()),
    saved: Ref.make<ReadonlyArray<AnswerBlockInput>>([]),
    unreadable: Ref.make(false),
    claudeCodeUnavailable: Ref.make(false),
    savedAnswers: Ref.make<ReadonlyArray<SaveBlockAnswerInput>>([]),
    savedStates: Ref.make<ReadonlyArray<SaveBlockStateInput>>([]),
  }).pipe(Effect.map(InMemoryLessonStore.of)),
)

export const layer = Layer.effect(
  LessonRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonStore
    const readable = Effect.flatMap(Ref.get(store.unreadable), (unreadable) =>
      unreadable ? refused("The lesson file can't be read") : Effect.void,
    )
    const claudeCodeReady = Effect.gen(function* () {
      if (yield* Ref.get(store.claudeCodeUnavailable))
        return yield* new ClaudeCodeUnavailableException()
    })
    const freeformOf = ({ dojoId, number, blockId }: RevealSolutionInput) =>
      Effect.gen(function* () {
        yield* readable
        const lesson = (yield* Ref.get(store.published))
          .get(dojoId)
          ?.find((candidate) => candidate.number === number)
        const block = lesson?.blocks.find(
          (candidate): candidate is FreeformBlock =>
            candidate._tag === 'Freeform' && candidate.id === blockId,
        )
        if (lesson === undefined || block === undefined)
          return yield* refused(`No freeform block ${blockId} in lesson ${number}`)
        return { lesson, block }
      })
    const replaceFreeform = ({ dojoId, number }: RevealSolutionInput, answered: FreeformBlock) =>
      Ref.update(store.published, (published) =>
        new Map(published).set(
          dojoId,
          (published.get(dojoId) ?? []).map((lesson) =>
            lesson.number === number
              ? {
                  ...lesson,
                  blocks: lesson.blocks.map((block) =>
                    block._tag === 'Freeform' && block.id === answered.id ? answered : block,
                  ),
                }
              : lesson,
          ),
        ),
      )
    const customOf = ({ dojoId, number, blockId }: RevealSolutionInput) =>
      Effect.gen(function* () {
        yield* readable
        const lesson = (yield* Ref.get(store.published))
          .get(dojoId)
          ?.find((candidate) => candidate.number === number)
        const block = lesson?.blocks.find(
          (candidate): candidate is CustomBlock =>
            candidate._tag === 'Custom' && candidate.id === blockId,
        )
        if (lesson === undefined || block === undefined)
          return yield* refused(`No custom block ${blockId} in lesson ${number}`)
        return { lesson, block }
      })
    const replaceCustom = ({ dojoId, number }: RevealSolutionInput, saved: CustomBlock) =>
      Ref.update(store.published, (published) =>
        new Map(published).set(
          dojoId,
          (published.get(dojoId) ?? []).map((lesson) =>
            lesson.number === number
              ? {
                  ...lesson,
                  blocks: lesson.blocks.map((block) =>
                    block._tag === 'Custom' && block.id === saved.id ? saved : block,
                  ),
                }
              : lesson,
          ),
        ),
      )
    return LessonRepository.of({
      list: (dojoId) => Effect.map(Ref.get(store.lessons), (lessons) => lessons.get(dojoId) ?? []),
      get: (dojoId, number) =>
        Effect.flatMap(Effect.andThen(readable, Ref.get(store.published)), (published) => {
          const lesson = published.get(dojoId)?.find((candidate) => candidate.number === number)
          return lesson === undefined
            ? Effect.fail(new LessonNotFoundException())
            : Effect.succeed(lesson)
        }),
      answerQuiz: ({ dojoId, number, blockId, option }) =>
        Effect.gen(function* () {
          const lessons = (yield* Ref.get(store.published)).get(dojoId) ?? []
          const lesson = lessons.find((candidate) => candidate.number === number)
          const quiz = lesson?.blocks.find(
            (block): block is QuizBlock => block._tag === 'Quiz' && block.id === blockId,
          )
          const key = (yield* Ref.get(store.quizKeys)).get(dojoId)?.get(blockId)
          if (lesson === undefined || quiz === undefined || key === undefined)
            return yield* refused(`No quiz ${blockId} in lesson ${number}`)
          if (quiz.reveal !== null) return yield* refused(`Quiz ${blockId} is over`)
          if (quiz.picks.includes(option)) return yield* refused(`Option ${option} already picked`)
          const picks = [...quiz.picks, option]
          const correct = option === key.correctOption
          const attemptsLeft =
            quiz.attempts - picks.filter((pick) => pick !== key.correctOption).length
          const reveal = correct || attemptsLeft === 0 ? key : null
          const answered: QuizBlock = { ...quiz, picks, reveal }
          yield* Ref.update(store.published, (published) =>
            new Map(published).set(
              dojoId,
              lessons.map((candidate) =>
                candidate === lesson
                  ? {
                      ...lesson,
                      blocks: lesson.blocks.map((block) => (block === quiz ? answered : block)),
                    }
                  : candidate,
              ),
            ),
          )
          return { correct, attemptsLeft, reveal } satisfies QuizResult
        }),
      answerBlock: (input) =>
        Effect.gen(function* () {
          const { lesson, block } = yield* freeformOf(input)
          if (lesson.finished) return yield* refused(`Lesson ${input.number} is finished`)
          if (block.solution !== null) return yield* refused(`Block ${block.id} is frozen`)
          yield* replaceFreeform(input, { ...block, answer: input.text })
          yield* Ref.update(store.saved, (saved) => [...saved, input])
        }),
      revealSolution: (input) =>
        Effect.gen(function* () {
          const { lesson, block } = yield* freeformOf(input)
          const solution = (yield* Ref.get(store.solutions)).get(input.dojoId)?.get(block.id)
          if (solution === undefined) return yield* refused(`No solution for ${block.id}`)
          if (lesson.finished) return yield* refused(`Lesson ${input.number} is finished`)
          if (block.answer.trim() === '') return yield* refused(`Nothing written in ${block.id}`)
          yield* replaceFreeform(input, { ...block, solution })
          return solution
        }),
      saveBlockAnswer: (input) =>
        Effect.gen(function* () {
          const { lesson, block } = yield* customOf(input)
          if (!block.answer) return yield* refused(`Block ${block.id} records no answer`)
          if (lesson.finished) return yield* refused(`Lesson ${input.number} is finished`)
          yield* replaceCustom(input, { ...block, value: input.value })
          yield* Ref.update(store.savedAnswers, (saved) => [...saved, input])
        }),
      saveBlockState: (input) =>
        Effect.gen(function* () {
          const { block } = yield* customOf(input)
          yield* replaceCustom(input, { ...block, state: input.value })
          yield* Ref.update(store.savedStates, (saved) => [...saved, input])
        }),
      finish: ({ dojoId, number }) =>
        Effect.gen(function* () {
          yield* readable
          const lessons = (yield* Ref.get(store.published)).get(dojoId) ?? []
          const lesson = lessons.find((candidate) => candidate.number === number)
          if (lesson === undefined) return yield* refused(`No lesson ${number}`)
          if (lesson.finished) return yield* refused(`Lesson ${number} is finished`)
          yield* claudeCodeReady
          yield* Ref.update(store.published, (published) =>
            new Map(published).set(
              dojoId,
              lessons.map((candidate) =>
                candidate === lesson ? { ...lesson, finished: true } : candidate,
              ),
            ),
          )
        }),
      startNext: ({ dojoId }) =>
        Effect.gen(function* () {
          const last = (yield* Ref.get(store.published)).get(dojoId)?.at(-1)
          if (last?.feedback == null) return yield* refused('No lesson reviewed')
          yield* claudeCodeReady
          const number = LessonNumber.make(last.number + 1)
          // The new lesson's session goes live, which closes the reviewed one.
          yield* Ref.update(store.published, (published) =>
            new Map(published).set(
              dojoId,
              (published.get(dojoId) ?? []).map((lesson) =>
                lesson === last ? { ...lesson, closed: true } : lesson,
              ),
            ),
          )
          yield* Ref.update(store.lessons, (lessons) =>
            new Map(lessons).set(dojoId, [
              ...(lessons.get(dojoId) ?? []),
              { number, status: 'agreeing' },
            ]),
          )
          return number
        }),
    })
  }),
).pipe(Layer.provideMerge(storeLayer))

// Main refuses such a pick, answer or reveal with a 4xx the adapter doesn't map, so it fails as infrastructure.
function refused(reason: string) {
  return Effect.fail(new InfrastructureException({ cause: new Error(reason) }))
}
