import { DojoId, LessonNumber, SessionId, WebUrl } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import type * as Layer from 'effect/Layer'

import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'
import type { Lesson, QuizReveal } from '@/domain/entities/lesson.entity'
import { LessonNotFoundException } from '@/domain/exceptions/lesson-not-found.exception'
import { LessonRepository } from '@/domain/repositories/lesson.repository'

/**
 * Each Dojo's lessons as main lists them, its published lessons in full, and what main reveals of
 * each quiz once it is over and of each freeform block once asked, by block id; and whether no
 * Claude Code can run a tutor, with every session closed.
 */
export type MainState = {
  lessons?: ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>
  published?: ReadonlyMap<DojoId, ReadonlyArray<Lesson>>
  quizKeys?: ReadonlyMap<DojoId, ReadonlyMap<string, QuizReveal>>
  solutions?: ReadonlyMap<DojoId, ReadonlyMap<string, string>>
  claudeCodeUnavailable?: boolean
}

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')
const BREAD = DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d')

const PROPOSED: LessonSummary = {
  number: LessonNumber.make(1),
  status: 'proposed',
  title: 'Ownership',
  objective: 'Predict moves',
  duration: 15,
  warmup: null,
}

const PUBLISHED: LessonSummary = {
  number: LessonNumber.make(1),
  status: 'published',
  title: 'Ownership and borrowing',
  objective: 'Predict when a value moves and when it is borrowed.',
  duration: 15,
  warmup: null,
}

const OWNERSHIP: Lesson = {
  number: LessonNumber.make(1),
  title: 'Ownership and borrowing',
  objective: 'Predict when a value moves and when it is borrowed.',
  duration: 15,
  primarySource: {
    title: 'The Rust Book, ch. 4',
    url: WebUrl.make('https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html'),
  },
  finished: false,
  blocks: [
    { _tag: 'Prose', markdown: 'Plain Markdown.' },
    { _tag: 'Code', language: 'rust', code: 'fn main() {}' },
    {
      _tag: 'Quiz',
      id: 'w1',
      warmup: true,
      question: 'What does `let b = a;` do?',
      attempts: 2,
      options: [{ text: 'Moves it' }, { text: 'Copies it' }],
      picks: [],
      reveal: null,
    },
    {
      _tag: 'Freeform',
      id: 'f1',
      warmup: false,
      mode: 'code',
      language: 'rust',
      prompt: 'Write `len`.',
      answer: '',
      solution: null,
    },
    { _tag: 'Custom', id: 'order', answer: true, value: null, state: null, version: '10aa84dd' },
  ],
  feedback: null,
  finishedAt: null,
  sessionId: SessionId.make('5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f'),
  closed: false,
  summary: null,
  addedRecords: [],
}

const REVIEWED: Lesson = {
  ...OWNERSHIP,
  finished: true,
  feedback: {
    w1: { verdict: 'correct', comment: 'Bien.' },
    f1: { verdict: 'partial', comment: 'Falta el lifetime.' },
  },
}

const MOVES: QuizReveal = {
  correctOption: 0,
  explanations: [{ option: 1, text: 'Only Copy types are copied.' }],
  explanation: null,
}

const LEN = 'fn len(s: &str) -> usize { s.len() }'

const SOLUTION = `\`\`\`rust\n${LEN}\n\`\`\``

const ANSWERABLE: MainState = {
  published: new Map([[RUST, [OWNERSHIP]]]),
  quizKeys: new Map([[RUST, new Map([['w1', MOVES]])]]),
  solutions: new Map([[RUST, new Map([['f1', SOLUTION]])]]),
}

const ANSWERED: MainState = {
  ...ANSWERABLE,
  published: new Map([
    [
      RUST,
      [
        {
          ...OWNERSHIP,
          blocks: OWNERSHIP.blocks.map((block) =>
            block._tag === 'Freeform' ? { ...block, answer: LEN } : block,
          ),
        },
      ],
    ],
  ]),
}

const FIGURE = {
  _tag: 'Custom',
  id: 'stack',
  answer: false,
  value: null,
  state: null,
  version: '00b9db44',
} as const

const WITH_FIGURE: MainState = {
  published: new Map([[RUST, [{ ...OWNERSHIP, blocks: [...OWNERSHIP.blocks, FIGURE] }]]]),
}

const FINISHED: MainState = {
  published: new Map([[RUST, [{ ...OWNERSHIP, finished: true }]]]),
}

export const lessonRepositoryConformance = (
  layer: (main: MainState) => Layer.Layer<LessonRepository, unknown>,
): void => {
  describe('LessonRepository', () => {
    describe('given a Dojo with a proposed lesson', () => {
      it.effect('should list it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const listed = yield* lessons.list(RUST)

          // Then
          expect(listed).toEqual([PROPOSED])
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      )
    })

    describe('given a Dojo with no lessons', () => {
      it.effect('should list none', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const listed = yield* lessons.list(BREAD)

          // Then
          expect(listed).toEqual([])
        }).pipe(Effect.provide(layer({ lessons: new Map([[RUST, [PROPOSED]]]) }))),
      )
    })

    describe('given a published lesson', () => {
      it.effect('should get it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const lesson = yield* lessons.get(RUST, LessonNumber.make(1))

          // Then
          expect(lesson).toEqual(OWNERSHIP)
        }).pipe(Effect.provide(layer({ published: new Map([[RUST, [OWNERSHIP]]]) }))),
      )
    })

    describe("given a finished lesson with the tutor's feedback", () => {
      it.effect('should get it with each verdict by block id', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const lesson = yield* lessons.get(RUST, LessonNumber.make(1))

          // Then
          expect(lesson.feedback).toEqual({
            w1: { verdict: 'correct', comment: 'Bien.' },
            f1: { verdict: 'partial', comment: 'Falta el lifetime.' },
          })
        }).pipe(Effect.provide(layer({ published: new Map([[RUST, [REVIEWED]]]) }))),
      )
    })

    describe('given no published lesson by that number', () => {
      it.effect('should fail to get it as not found', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(lessons.get(RUST, LessonNumber.make(2)))

          // Then
          expect(error).toEqual(new LessonNotFoundException())
        }).pipe(Effect.provide(layer({ published: new Map([[RUST, [OWNERSHIP]]]) }))),
      )
    })

    describe('given an untouched quiz with two attempts', () => {
      it.effect('should correct a wrong pick, revealing nothing, and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const result = yield* lessons.answerQuiz({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'w1',
            option: 1,
          })

          // Then
          expect({ result, quiz: quizOf(yield* lessons.get(RUST, LessonNumber.make(1))) }).toEqual({
            result: { correct: false, attemptsLeft: 1, reveal: null },
            quiz: expect.objectContaining({ picks: [1], reveal: null }),
          })
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )

      it.effect('should correct a right pick, revealing the answer, and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const result = yield* lessons.answerQuiz({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'w1',
            option: 0,
          })

          // Then
          expect({ result, quiz: quizOf(yield* lessons.get(RUST, LessonNumber.make(1))) }).toEqual({
            result: { correct: true, attemptsLeft: 2, reveal: MOVES },
            quiz: expect.objectContaining({ picks: [0], reveal: MOVES }),
          })
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )
    })

    describe('given a quiz whose option was already picked', () => {
      it.effect('should fail to pick it again', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository
          const input = {
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'w1',
            option: 1,
          }
          yield* lessons.answerQuiz(input)

          // When
          const error = yield* Effect.flip(lessons.answerQuiz(input))

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )
    })
    describe('given an untouched freeform block', () => {
      it.effect('should save an answer and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          yield* lessons.answerBlock({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'f1',
            text: LEN,
          })

          // Then
          expect(freeformOf(yield* lessons.get(RUST, LessonNumber.make(1)))).toEqual(
            expect.objectContaining({ answer: LEN, solution: null }),
          )
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )

      it.effect('should fail to reveal its solution', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(
            lessons.revealSolution({ dojoId: RUST, number: LessonNumber.make(1), blockId: 'f1' }),
          )

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )
    })

    describe('given an answered freeform block', () => {
      it.effect('should reveal its solution and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const solution = yield* lessons.revealSolution({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'f1',
          })

          // Then
          expect({
            solution,
            block: freeformOf(yield* lessons.get(RUST, LessonNumber.make(1))),
          }).toEqual({
            solution: SOLUTION,
            block: expect.objectContaining({ answer: LEN, solution: SOLUTION }),
          })
        }).pipe(Effect.provide(layer(ANSWERED))),
      )
    })

    describe('given an untouched answer block', () => {
      it.effect('should save the answer it records and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          yield* lessons.saveBlockAnswer({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'order',
            value: [3, 1, 0, 2],
          })

          // Then
          expect(customOf(yield* lessons.get(RUST, LessonNumber.make(1)), 'order')).toEqual({
            _tag: 'Custom',
            id: 'order',
            answer: true,
            value: [3, 1, 0, 2],
            state: null,
            version: '10aa84dd',
          })
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )

      it.effect('should save its UI state and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          yield* lessons.saveBlockState({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'order',
            value: { step: 2 },
          })

          // Then
          expect(customOf(yield* lessons.get(RUST, LessonNumber.make(1)), 'order')).toEqual({
            _tag: 'Custom',
            id: 'order',
            answer: true,
            value: null,
            state: { step: 2 },
            version: '10aa84dd',
          })
        }).pipe(Effect.provide(layer(ANSWERABLE))),
      )
    })

    describe('given a figure', () => {
      it.effect('should fail to save an answer for it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(
            lessons.saveBlockAnswer({
              dojoId: RUST,
              number: LessonNumber.make(1),
              blockId: 'stack',
              value: 1,
            }),
          )

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(Effect.provide(layer(WITH_FIGURE))),
      )
    })

    describe('given a finished lesson with an answer block', () => {
      it.effect('should fail to save an answer', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(
            lessons.saveBlockAnswer({
              dojoId: RUST,
              number: LessonNumber.make(1),
              blockId: 'order',
              value: [3, 1, 0, 2],
            }),
          )

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(Effect.provide(layer(FINISHED))),
      )

      it.effect('should still save its UI state and keep it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          yield* lessons.saveBlockState({
            dojoId: RUST,
            number: LessonNumber.make(1),
            blockId: 'order',
            value: { step: 3 },
          })

          // Then
          expect(customOf(yield* lessons.get(RUST, LessonNumber.make(1)), 'order')).toEqual(
            expect.objectContaining({ state: { step: 3 } }),
          )
        }).pipe(Effect.provide(layer(FINISHED))),
      )
    })

    describe('given a published lesson in progress', () => {
      it.effect('should finish it', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          yield* lessons.finish({ dojoId: RUST, number: LessonNumber.make(1) })

          // Then
          expect((yield* lessons.get(RUST, LessonNumber.make(1))).finished).toEqual(true)
        }).pipe(Effect.provide(layer(ANSWERED))),
      )
    })

    describe('given a published lesson, and no Claude Code to run the tutor', () => {
      it.effect('should fail for want of it to finish it, leaving it open', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(
            lessons.finish({ dojoId: RUST, number: LessonNumber.make(1) }),
          )

          // Then
          expect({
            error: error._tag,
            finished: (yield* lessons.get(RUST, LessonNumber.make(1))).finished,
          }).toEqual({ error: 'ClaudeCodeUnavailableException', finished: false })
        }).pipe(Effect.provide(layer({ ...ANSWERABLE, claudeCodeUnavailable: true }))),
      )
    })

    describe('given a reviewed lesson, and no Claude Code to run the tutor', () => {
      it.effect('should fail for want of it to start the next', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(lessons.startNext({ dojoId: RUST }))

          // Then
          expect({ error: error._tag, lessons: yield* lessons.list(RUST) }).toEqual({
            error: 'ClaudeCodeUnavailableException',
            lessons: [PUBLISHED],
          })
        }).pipe(
          Effect.provide(
            layer({
              lessons: new Map([[RUST, [PUBLISHED]]]),
              published: new Map([[RUST, [REVIEWED]]]),
              claudeCodeUnavailable: true,
            }),
          ),
        ),
      )
    })

    describe('given a finished lesson', () => {
      it.effect('should fail to finish it again', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(
            lessons.finish({ dojoId: RUST, number: LessonNumber.make(1) }),
          )

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(Effect.provide(layer(FINISHED))),
      )
    })

    describe("given lesson 1 with the tutor's feedback", () => {
      it.effect('should start lesson 2, list it as being agreed and close lesson 1', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const number = yield* lessons.startNext({ dojoId: RUST })

          // Then
          expect({
            number,
            listed: yield* lessons.list(RUST),
            closed: (yield* lessons.get(RUST, LessonNumber.make(1))).closed,
          }).toEqual({
            number: 2,
            listed: [PUBLISHED, { number: 2, status: 'agreeing' }],
            closed: true,
          })
        }).pipe(
          Effect.provide(
            layer({
              lessons: new Map([[RUST, [PUBLISHED]]]),
              published: new Map([[RUST, [REVIEWED]]]),
            }),
          ),
        ),
      )
    })

    describe('given lesson 1 under review', () => {
      it.effect('should fail to start the next lesson', () =>
        Effect.gen(function* () {
          // Given
          const lessons = yield* LessonRepository

          // When
          const error = yield* Effect.flip(lessons.startNext({ dojoId: RUST }))

          // Then
          expect(error._tag).toEqual('InfrastructureException')
        }).pipe(
          Effect.provide(
            layer({
              lessons: new Map([[RUST, [PUBLISHED]]]),
              published: new Map([[RUST, [{ ...OWNERSHIP, finished: true }]]]),
            }),
          ),
        ),
      )
    })
  })
}

function freeformOf(lesson: Lesson) {
  return lesson.blocks.find((block) => block._tag === 'Freeform')
}

function customOf(lesson: Lesson, id: string) {
  return lesson.blocks.find((block) => block._tag === 'Custom' && block.id === id)
}

function quizOf(lesson: Lesson) {
  return lesson.blocks.find((block) => block._tag === 'Quiz')
}
