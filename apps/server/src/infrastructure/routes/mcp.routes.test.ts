import { DojoId, DojoTopic, LessonNumber, SessionId } from '@dojo/api-schema'
import { version } from '@dojo/server/package.json'
import { describe, expect, it } from '@effect/vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { Effect, Exit, Layer, Option, Ref, Scope, SubscriptionRef } from 'effect'

import { type Dojo, LiveSession } from '@/domain/entities/dojo.entity'
import * as DojoMother from '@/domain/entities/dojo.mother'
import { LessonFile } from '@/domain/entities/lesson-file.entity'
import * as LessonFileMother from '@/domain/entities/lesson-file.mother'
import type { LessonProgress } from '@/domain/entities/lesson-progress.entity'
import * as LessonProgressMother from '@/domain/entities/lesson-progress.mother'
import * as LessonProposalMother from '@/domain/entities/lesson-proposal.mother'
import { Resources } from '@/domain/entities/resources.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { LessonFileRepository } from '@/domain/repositories/lesson-file.repository'
import { McpServerRepository } from '@/domain/repositories/mcp-server.repository'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryReferenceRepository from '@/infrastructure/repositories/files/in-memory-reference.repository'
import * as InMemoryResourcesRepository from '@/infrastructure/repositories/files/in-memory-resources.repository'
import * as InMemoryLessonFileRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-file.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import { InMemoryLessonProgressStore } from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'

import * as McpRoutes from './mcp.routes'

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')
const BREAD = DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d')

const SESSION = SessionId.make('5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f')
const OTHER_SESSION = SessionId.make('1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f')

const OWNERSHIP = { title: 'Ownership', objective: 'Predict moves', duration: 15 }

const PRIMARY = 'https://doc.rust-lang.org/book/ch04-00-understanding-ownership.html'

const RESOURCES = new Resources({
  text: [
    '# Resources',
    '',
    '## To learn from',
    '',
    `- [The Rust Book, ch. 4](${PRIMARY}) (primary): read it first.`,
    '- [Rust by Example](https://doc.rust-lang.org/rust-by-example/): to try things.',
    '',
    '## People to ask',
    '',
    '- [Rust users forum](https://users.rust-lang.org/): ask anything.',
    '',
    '## Still missing',
    '',
    'Nothing.',
    '',
  ].join('\n'),
})

const GIVE_FEEDBACK = {
  name: 'give_feedback',
  arguments: {
    items: [
      { blockId: 'w1', verdict: 'correct', comment: 'Bien.' },
      { blockId: 'f1', verdict: 'partial', comment: 'Falta el lifetime.' },
    ],
  },
}

const PUBLISH = { name: 'publish_lesson', arguments: { path: 'lessons/0001-ownership.md' } }

const ANSWERED_MEANWHILE = { f1: { text: 's.len()', revealed: false } }

describe('mcpRoutes', () => {
  describe("given a session's token", () => {
    it.effect("should introduce itself with Dojo's version", () =>
      Effect.gen(function* () {
        // Given
        const connection = yield* connect(RUST)

        // When
        const client = yield* clientOf(connection)

        // Then
        expect(client.getServerVersion()).toEqual({ name: 'dojo', version })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should list the app tools with the schemas of their inputs', () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const { tools } = yield* Effect.promise(() => client.listTools())

        // Then
        expect(
          tools.map((tool) => ({
            name: tool.name,
            type: tool.inputSchema.type,
            required: tool.inputSchema.required,
            properties: Object.fromEntries(
              Object.entries(tool.inputSchema.properties ?? {}).map(([key, value]) => [
                key,
                typeOf(value),
              ]),
            ),
          })),
        ).toEqual([
          {
            name: 'propose_lesson',
            type: 'object',
            required: ['title', 'objective', 'duration'],
            properties: {
              title: 'string',
              objective: 'string',
              duration: 'integer',
              warmup: 'string',
            },
          },
          {
            name: 'publish_lesson',
            type: 'object',
            required: ['path'],
            properties: { path: 'string' },
          },
          {
            name: 'give_feedback',
            type: 'object',
            required: ['items'],
            properties: { items: 'array' },
          },
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should save a proposal in its own Dojo only, and tell the client', () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({ name: 'propose_lesson', arguments: OWNERSHIP }),
        )

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson.',
            },
          ],
        })
        expect(yield* sideEffects()).toEqual({
          dojos: [rust({ proposal: Option.some(LessonProposalMother.create()) }), bread()],
          published: [
            { topic: 'dojo', event: { _tag: 'LessonProposed', dojoId: RUST, number: 1 } },
          ],
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect("should reach the other Dojo with the other session's token", () =>
      Effect.gen(function* () {
        // Given
        yield* connect(RUST)
        const client = yield* clientOf(yield* connect(BREAD))

        // When
        yield* Effect.promise(() =>
          client.callTool({ name: 'propose_lesson', arguments: OWNERSHIP }),
        )

        // Then
        expect((yield* sideEffects()).dojos).toEqual([
          rust(),
          bread({ proposal: Option.some(LessonProposalMother.create()) }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should answer an input the tool rejects as an error', () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({
            name: 'propose_lesson',
            arguments: { title: '', objective: 'x', duration: 15 },
          }),
        )

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: "propose_lesson's input is invalid. Fix it and call it again.\ntitle: Expected a value with a length of at least 1",
            },
          ],
          isError: true,
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given lesson 1 proposed and its file written, not published yet', () => {
    it.effect('should keep a new proposal as lesson 1, which needs no warm-up', () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo([rust({ proposal: Option.some(LessonProposalMother.create()) }), bread()])
        yield* seedLessons([LessonFileMother.create()])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({ name: 'propose_lesson', arguments: { ...OWNERSHIP, duration: 20 } }),
        )

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: 'Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson.',
            },
          ],
        })
        expect((yield* sideEffects()).dojos).toEqual([
          rust({ proposal: Option.some(LessonProposalMother.create({ duration: 20 })) }),
          bread(),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given a valid lesson file, publish_lesson', () => {
    it.effect('should publish it, end the proposal and tell the client', () =>
      Effect.gen(function* () {
        // Given
        yield* seedDojo([rust({ proposal: Option.some(LessonProposalMother.create()) }), bread()])
        yield* seedLessons([LessonFileMother.create()])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 1, Ownership and borrowing.' }],
        })
        expect(yield* sideEffects()).toEqual({
          dojos: [rust(), bread()],
          published: [
            { topic: 'dojo', event: { _tag: 'LessonPublished', dojoId: RUST, number: 1 } },
          ],
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect("should take the lesson's absolute path inside the Dojo too", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        const folder = (yield* DojoRepository).folder(RUST)
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({
            name: 'publish_lesson',
            arguments: { path: `${folder}/lessons/0001-ownership.md` },
          }),
        )

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 1, Ownership and borrowing.' }],
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should publish it with its warnings after the confirmation', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({
            text: LessonFileMother.EXAMPLE.replace(
              '  - text: Copies it, so both stay valid',
              '  - text: Copies it, so both `a` and `b` stay valid and own their own heap bytes',
            ),
          }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: [
                'Published lesson 1, Ownership and borrowing.',
                'It has 1 warning, worth fixing before the learner starts:',
                'line 11: Quiz options have clearly different lengths. Make them similar.',
              ].join('\n'),
            },
          ],
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given an invalid lesson file, publish_lesson', () => {
    it.effect('should answer every issue by line, and publish nothing', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({
            text: LessonFileMother.EXAMPLE.replace(
              ['primarySource:', '  title: The Rust Book, ch. 4', `  url: ${PRIMARY}`, ''].join(
                '\n',
              ),
              '',
            ).replace(
              '  - text: Copies it, so both stay valid',
              '  - text: Copies it, so both stay valid\n    correct: true',
            ),
          }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: [
                'The lesson has 2 issues. Fix them and call publish_lesson again.',
                'line 1: The frontmatter needs primarySource, with title and url.',
                'line 8: A quiz has exactly one correct option, and this one has 2.',
              ].join('\n'),
            },
          ],
          isError: true,
        })
        expect(yield* progressOf(RUST)).toEqual([])
        expect((yield* sideEffects()).published).toEqual([])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect("should answer a primary source that isn't the resources' primary one", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({
            text: LessonFileMother.EXAMPLE.replace(
              `  url: ${PRIMARY}`,
              '  url: https://doc.rust-lang.org/rust-by-example/',
            ),
          }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: [
                'The lesson has 1 issue. Fix it and call publish_lesson again.',
                `line 1: primarySource must be the resource marked (primary) in RESOURCES.md: ${PRIMARY}.`,
              ].join('\n'),
            },
          ],
          isError: true,
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should answer its warnings after its issues', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({
            text: LessonFileMother.EXAMPLE.replace(
              `  url: ${PRIMARY}`,
              '  url: https://doc.rust-lang.org/rust-by-example/',
            ).replace(
              '  - text: Copies it, so both stay valid',
              '  - text: Copies it, so both `a` and `b` stay valid and own their own heap bytes',
            ),
          }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: [
                'The lesson has 1 issue. Fix it and call publish_lesson again.',
                `line 1: primarySource must be the resource marked (primary) in RESOURCES.md: ${PRIMARY}.`,
                'It also has 1 warning, worth fixing:',
                'line 11: Quiz options have clearly different lengths. Make them similar.',
              ].join('\n'),
            },
          ],
          isError: true,
        })
        expect(yield* progressOf(RUST)).toEqual([])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe("given a path that isn't this session's lesson, publish_lesson", () => {
    it.effect.each([
      ['outside lessons/', '../MISSION.md'],
      ['deeper in lessons/', 'lessons/drafts/0001-ownership.md'],
      ["not a lesson's name", 'lessons/notes.md'],
    ] as const)('with a path %s, should refuse it', ([, path]) =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({ name: 'publish_lesson', arguments: { path } }),
        )

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'publish_lesson takes a file under lessons/.' }],
          isError: true,
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('with no such file, should say so', () =>
      Effect.gen(function* () {
        // Given
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: "lessons/0001-ownership.md doesn't exist. Write the lesson, then call publish_lesson.",
            },
          ],
          isError: true,
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('after another lesson published in this session, should refuse it', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create(),
          LessonFileMother.create({ number: LessonNumber.make(2), fileName: '0002-x.md' }),
        ])
        yield* seedProgress([LessonProgressMother.create({ sessionId: SESSION })])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({ name: 'publish_lesson', arguments: { path: 'lessons/0002-x.md' } }),
        )

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'This session already published lesson 1.' }],
          isError: true,
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given the lesson already published, publish_lesson', () => {
    it.effect('should publish it again, keeping the answers of the blocks it still has', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({
            text: LessonFileMother.EXAMPLE.slice(
              0,
              LessonFileMother.EXAMPLE.indexOf('````freeform'),
            ),
          }),
        ])
        yield* seedProgress([
          LessonProgressMother.create({
            sessionId: SESSION,
            answers: { f1: { text: 's.len()', revealed: false } },
            quizHistory: { w1: { picks: [0] } },
          }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 1, Ownership and borrowing.' }],
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({
            sessionId: SESSION,
            quizHistory: { w1: { picks: [0] } },
          }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should publish it under a new slug, though its old file sorts first', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create({ fileName: '0001-moves.md', text: 'half a draft' }),
          LessonFileMother.create(),
        ])
        yield* seedProgress([LessonProgressMother.create({ slug: 'moves', sessionId: SESSION })])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 1, Ownership and borrowing.' }],
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )

    it.effect('should keep an answer saved while it checked the file', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        yield* seedProgress([LessonProgressMother.create({ sessionId: SESSION })])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 1, Ownership and borrowing.' }],
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION, answers: ANSWERED_MEANWHILE }),
        ])
      }).pipe(
        Effect.scoped,
        Effect.provide(
          fakes(
            seedProgress([
              LessonProgressMother.create({ sessionId: SESSION, answers: ANSWERED_MEANWHILE }),
            ]),
          ),
        ),
      ),
    )

    it.effect('should refuse to change it once finished while it checked the file', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        yield* seedProgress([LessonProgressMother.create({ sessionId: SESSION })])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: "Lesson 1 is finished, so it can't change." }],
          isError: true,
        })
        expect(yield* progressOf(RUST)).toEqual([
          LessonProgressMother.create({ sessionId: SESSION, finished: true }),
        ])
      }).pipe(
        Effect.scoped,
        Effect.provide(
          fakes(
            seedProgress([LessonProgressMother.create({ sessionId: SESSION, finished: true })]),
          ),
        ),
      ),
    )

    it.effect('once finished, should refuse to change it', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        const finished = LessonProgressMother.create({ sessionId: SESSION, finished: true })
        yield* seedProgress([finished])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(PUBLISH))

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: "Lesson 1 is finished, so it can't change." }],
          isError: true,
        })
        expect(yield* progressOf(RUST)).toEqual([finished])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given the lesson published by an earlier session, publish_lesson', () => {
    it.effect('should let this session publish its own', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([
          LessonFileMother.create(),
          LessonFileMother.create({
            number: LessonNumber.make(2),
            fileName: '0002-borrowing.md',
            text: LessonFileMother.EXAMPLE.replace('```quiz id=w1', '```quiz id=w1 warmup'),
          }),
        ])
        const earlier = LessonProgressMother.create({
          sessionId: OTHER_SESSION,
          finished: true,
        })
        yield* seedProgress([earlier])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() =>
          client.callTool({
            name: 'publish_lesson',
            arguments: { path: 'lessons/0002-borrowing.md' },
          }),
        )

        // Then
        expect(result).toEqual({
          content: [{ type: 'text', text: 'Published lesson 2, Ownership and borrowing.' }],
        })
        expect(yield* progressOf(RUST)).toEqual([
          earlier,
          LessonProgressMother.create({
            number: LessonNumber.make(2),
            slug: 'borrowing',
            sessionId: SESSION,
          }),
        ])
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given lesson 1 finished, give_feedback', () => {
    it.effect('should keep the feedback and tell the client', () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        yield* seedProgress([LessonProgressMother.create({ sessionId: SESSION, finished: true })])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(GIVE_FEEDBACK))

        // Then
        const [progress] = yield* progressOf(RUST)
        expect({
          result,
          items: Option.map(progress?.feedback ?? Option.none(), (feedback) => feedback.items),
          published: (yield* sideEffects()).published,
        }).toEqual({
          result: {
            content: [
              {
                type: 'text',
                text: 'Feedback saved. Sum it up in the chat, then update the learning records.',
              },
            ],
          },
          items: Option.some({
            w1: { verdict: 'correct', comment: 'Bien.' },
            f1: { verdict: 'partial', comment: 'Falta el lifetime.' },
          }),
          published: [{ topic: 'dojo', event: { _tag: 'FeedbackGiven', dojoId: RUST, number: 1 } }],
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given lesson 1 not finished, give_feedback', () => {
    it.effect("should say the learner hasn't finished it, and keep nothing", () =>
      Effect.gen(function* () {
        // Given
        yield* seedLessons([LessonFileMother.create()])
        const studying = LessonProgressMother.create({ sessionId: SESSION })
        yield* seedProgress([studying])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(GIVE_FEEDBACK))

        // Then
        expect({ result, progress: yield* progressOf(RUST) }).toEqual({
          result: {
            content: [{ type: 'text', text: "The learner hasn't finished lesson 1 yet." }],
            isError: true,
          },
          progress: [studying],
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given no lesson published in this session, give_feedback', () => {
    it.effect('should say there is nothing to give feedback on', () =>
      Effect.gen(function* () {
        // Given
        yield* seedProgress([
          LessonProgressMother.create({ sessionId: OTHER_SESSION, finished: true }),
        ])
        const client = yield* clientOf(yield* connect(RUST))

        // When
        const result = yield* Effect.promise(() => client.callTool(GIVE_FEEDBACK))

        // Then
        expect(result).toEqual({
          content: [
            {
              type: 'text',
              text: "This session hasn't published a lesson, so there is nothing to give feedback on.",
            },
          ],
          isError: true,
        })
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given a request without a known token', () => {
    it.effect.each([
      ['no Authorization header', {}],
      ['an unknown token', { Authorization: 'Bearer nope' }],
    ] as const)('with %s, should refuse it as unauthorized', ([, headers]) =>
      Effect.gen(function* () {
        // Given
        const { url } = yield* connect(RUST)

        // When
        const status = yield* initializeStatus(url, headers)

        // Then
        expect(status).toEqual(401)
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })

  describe('given a token whose session closed', () => {
    it.effect('should refuse it as unauthorized', () =>
      Effect.gen(function* () {
        // Given
        const session = yield* Scope.make()
        const { url, token } = yield* connect(RUST).pipe(Scope.provide(session))
        yield* Scope.close(session, Exit.void)

        // When
        const status = yield* initializeStatus(url, { Authorization: `Bearer ${token}` })

        // Then
        expect(status).toEqual(401)
      }).pipe(Effect.scoped, Effect.provide(fakes())),
    )
  })
})

function typeOf(property: unknown): unknown {
  return typeof property === 'object' && property !== null && 'type' in property
    ? property.type
    : undefined
}

function rust(overrides: Partial<ConstructorParameters<typeof Dojo>[0]> = {}) {
  return DojoMother.create({
    id: RUST,
    liveSession: Option.some(new LiveSession({ id: SESSION, nativeId: Option.none() })),
    ...overrides,
  })
}

function bread(overrides: Partial<ConstructorParameters<typeof Dojo>[0]> = {}) {
  return DojoMother.create({ id: BREAD, topic: DojoTopic.make('pan de masa madre'), ...overrides })
}

// `meanwhile` runs as publish_lesson reads the lesson file, as a request landing then would.
function fakes(meanwhile: Effect.Effect<void, never, InMemoryLessonProgressStore> = Effect.void) {
  const seeded = Layer.effectDiscard(
    Effect.all([
      seedDojo([rust(), bread()]),
      InMemoryResourcesRepository.InMemoryResourcesStore.use((store) =>
        Ref.set(store.resources, new Map([[RUST, RESOURCES]])),
      ),
    ]),
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryLessonFileRepository.layer,
        InMemoryLessonProgressRepository.layer,
        InMemoryResourcesRepository.layer,
        InMemoryReferenceRepository.layer,
        InMemoryClientEventRepository.layer,
      ),
    ),
  )
  return McpRoutes.tools.pipe(
    Layer.provideMerge(McpRoutes.layer),
    Layer.provide(lessonFilesReadDuring(meanwhile)),
    Layer.provideMerge(seeded),
  )
}

function lessonFilesReadDuring(meanwhile: Effect.Effect<void, never, InMemoryLessonProgressStore>) {
  return Layer.effect(
    LessonFileRepository,
    Effect.gen(function* () {
      const inner = yield* LessonFileRepository
      const store = yield* InMemoryLessonProgressStore
      return LessonFileRepository.of({
        ...inner,
        get: (dojoId, fileName) =>
          meanwhile.pipe(
            Effect.provideService(InMemoryLessonProgressStore, store),
            Effect.andThen(inner.get(dojoId, fileName)),
          ),
      })
    }),
  )
}

const seedDojo = (dojos: ReadonlyArray<Dojo>) =>
  InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos))

const seedLessons = (lessons: ReadonlyArray<LessonFile>) =>
  InMemoryLessonFileRepository.InMemoryLessonFileStore.use((store) =>
    Ref.set(store.lessons, new Map([[RUST, lessons]])),
  )

const seedProgress = (progress: ReadonlyArray<LessonProgress>) =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Ref.set(store.progress, new Map([[RUST, progress]])),
  )

const progressOf = (dojoId: DojoId) =>
  InMemoryLessonProgressRepository.InMemoryLessonProgressStore.use((store) =>
    Effect.map(Ref.get(store.progress), (all) => all.get(dojoId) ?? []),
  )

const connect = (dojoId: DojoId) => McpServerRepository.use((server) => server.connect(dojoId))

const clientOf = (connection: { url: string; token: string }) =>
  Effect.acquireRelease(
    Effect.promise(async () => {
      const client = new Client({ name: 'dojo-test', version: '0.0.0' })
      await client.connect(
        new StreamableHTTPClientTransport(new URL(connection.url), {
          requestInit: { headers: { Authorization: `Bearer ${connection.token}` } },
        }),
      )
      return client
    }),
    (client) => Effect.promise(() => client.close()),
  )

const initializeStatus = (url: string, headers: Readonly<Record<string, string>>) =>
  Effect.promise(async () => {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/json',
        Accept: 'application/json, text/event-stream',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: {
          protocolVersion: '2025-06-18',
          capabilities: {},
          clientInfo: { name: 'dojo-test', version: '0.0.0' },
        },
      }),
    })
    await response.body?.cancel()
    return response.status
  })

const sideEffects = Effect.fn(function* () {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore
  const events = yield* InMemoryClientEventRepository.InMemoryClientEventStore
  return {
    dojos: yield* Ref.get(dojos.dojos),
    published: yield* SubscriptionRef.get(events.published),
  }
})
