import type * as Api from '@dojo/api-schema'
import { DojoId, LessonNumber, QueuedMessageId, Seq, SessionId, WebUrl } from '@dojo/api-schema'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as ManagedRuntime from 'effect/ManagedRuntime'
import * as Ref from 'effect/Ref'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'

import { createQueryClient } from '@/application/contexts/app/query-client.context'
import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { Connection } from '@/domain/entities/connection.entity'
import { Dojo } from '@/domain/entities/dojo.entity'
import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'
import type {
  CustomBlock,
  FreeformBlock,
  Lesson,
  LessonBlock,
  QuizBlock,
  QuizReveal,
} from '@/domain/entities/lesson.entity'
import { Transcript } from '@/domain/entities/transcript.entity'
import { SessionRepository } from '@/domain/repositories/session.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryExternalLinkRepository from '@/infrastructure/repositories/external-link/in-memory-external-link.repository'
import * as InMemoryFilesRepository from '@/infrastructure/repositories/files/in-memory-files.repository'
import * as InMemoryLessonRepository from '@/infrastructure/repositories/lesson/in-memory-lesson.repository'
import * as InMemoryServerEventRepository from '@/infrastructure/repositories/server-event/in-memory-server-event.repository'
import * as InMemorySessionRepository from '@/infrastructure/repositories/session/in-memory-session.repository'
import { routeTree } from '@/routeTree.gen'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')

const NOTE = 'Your tutor proposes it from your learning records. Agree or change it in the chat.'

const OWNERSHIP: LessonSummary = {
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

const DIAGRAM = 'graph TD\n  a --> b'

const LESSON: Lesson = {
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
    {
      _tag: 'Prose',
      markdown: `Each value has one owner, and $x^2$ costs nothing.\n\n\`\`\`mermaid\n${DIAGRAM}\n\`\`\``,
    },
    {
      _tag: 'Quiz',
      id: 'w1',
      warmup: false,
      question: 'What does `let b = a;` do to a `String` named `a`?',
      attempts: 1,
      options: [
        { text: 'Moves it, so a is invalid' },
        { text: 'Copies it, so both stay valid' },
        { text: 'Borrows it until b drops' },
      ],
      picks: [],
      reveal: null,
    },
    { _tag: 'Code', language: 'rust', code: 'fn main() { let s = String::from("hi"); }' },
    {
      _tag: 'Freeform',
      id: 'f1',
      warmup: false,
      mode: 'code',
      language: 'rust',
      prompt: 'Write a function that takes a `&str` and returns its length.',
      answer: '',
      solution: null,
    },
    { _tag: 'Custom', id: 'order', answer: true, value: null, state: null, version: '10aa84dd' },
    { _tag: 'Custom', id: 'stack', answer: false, value: null, state: null, version: '00b9db44' },
  ],
  feedback: null,
  finishedAt: null,
  sessionId: SessionId.make('5b8f7c1e-2d3a-4b6c-9e8f-1a2b3c4d5e6f'),
  closed: false,
  summary: null,
  addedRecords: [],
}

const WRITING = 'Your tutor is writing. You can answer once it is published.'

const UNREADABLE =
  "This lesson's file can't be read. Ask your tutor to fix it and publish it again."

const DRAFT_PROSE: Api.LessonBlockDto = { _tag: 'Prose', markdown: 'Each value has one owner.' }

const DRAFT_QUIZ: Api.LessonBlockDto = {
  _tag: 'Quiz',
  id: 'q1',
  warmup: false,
  question: 'What does `let b = a;` do?',
  attempts: 1,
  options: [{ text: 'Moves a' }, { text: 'Copies a' }],
  picks: [],
  reveal: null,
}

const MOVES: QuizBlock = {
  _tag: 'Quiz',
  id: 'w1',
  warmup: false,
  question: 'What does `let b = a;` do to a `String` named `a`?',
  attempts: 2,
  options: [
    { text: 'Moves it, so a is invalid' },
    { text: 'Copies it, so both stay valid' },
    { text: 'Borrows it until b drops' },
  ],
  picks: [],
  reveal: null,
}

const MOVES_KEY: QuizReveal = {
  correctOption: 0,
  explanations: [
    { option: 0, text: 'String is not Copy, so the value moves.' },
    { option: 1, text: 'Only Copy types are copied.' },
  ],
  explanation: 'Assignment moves unless the type is Copy.',
}

const COPIES: QuizBlock = {
  _tag: 'Quiz',
  id: 'w2',
  warmup: false,
  question: 'Does `let n = m;` move an `i32`?',
  attempts: 1,
  options: [{ text: 'No, it copies it' }, { text: 'Yes, it moves it' }],
  picks: [],
  reveal: null,
}

const COPIES_KEY: QuizReveal = {
  correctOption: 0,
  explanations: [{ option: 0, text: 'i32 is Copy.' }],
  explanation: null,
}

const LEN = 'fn len(s: &str) -> usize { s.len() }'

const LEN_SOLUTION = `\`\`\`rust\n${LEN}\n\`\`\``

const F1: FreeformBlock = {
  _tag: 'Freeform',
  id: 'f1',
  warmup: false,
  mode: 'code',
  language: 'rust',
  prompt: 'Write a function that takes a `&str` and returns its length.',
  answer: '',
  solution: null,
}

const RECALL: FreeformBlock = {
  _tag: 'Freeform',
  id: 'r1',
  warmup: false,
  mode: 'recall',
  language: null,
  prompt: 'Name the trait that lets a value be copied.',
  answer: '',
  solution: null,
}

const ESSAY: FreeformBlock = {
  _tag: 'Freeform',
  id: 'e1',
  warmup: false,
  mode: 'write',
  language: null,
  prompt: 'Explain when a value moves.',
  answer: '',
  solution: null,
}

const GOT: QuizBlock = { ...MOVES, picks: [0], reveal: MOVES_KEY }

const ONE_BLANK = lessonOf(GOT, { ...F1, answer: LEN }, COPIES)

const UNDER_REVIEW: Lesson = {
  ...lessonOf(GOT, { ...F1, answer: LEN }, { ...COPIES, id: 'q2' }),
  finished: true,
}

const REVIEWED: Lesson = {
  ...UNDER_REVIEW,
  feedback: {
    w1: { verdict: 'correct', comment: 'Bien.' },
    f1: { verdict: 'partial', comment: 'Falta el lifetime.' },
  },
}

const NOT_ANSWERED = 'Not answered. Your tutor takes it up in a later lesson.'

const ORDER: CustomBlock = {
  _tag: 'Custom',
  id: 'order',
  answer: true,
  value: null,
  state: null,
  version: '10aa84dd',
}

const STACK: CustomBlock = {
  _tag: 'Custom',
  id: 'stack',
  answer: false,
  value: null,
  state: null,
  version: '00b9db44',
}

const INIT = { dojo: 'init', answer: null, state: null, readOnly: false, theme: 'light' }

const S1 = SessionId.make('6c9a8d2f-3e4b-4c7d-8f9a-2b3c4d5e6f7a')

const S2 = SessionId.make('7d0b9e3a-4f5c-4d8e-9a0b-3c4d5e6f7a8b')

const SUMMARY = 'Hoy has entendido los moves…'

// Lesson 1 reviewed and summed up in session S1, and lesson 2 being agreed in the live session.
const PAST: Lesson = {
  ...REVIEWED,
  finishedAt: '2026-12-20T10:00:00.000Z',
  sessionId: S1,
  closed: true,
  summary: SUMMARY,
  addedRecords: [7, 8],
}

const AGREEING: LessonSummary = { number: LessonNumber.make(2), status: 'agreeing' }

const LESSON_1_SESSION = new Transcript({
  seq: Seq.make(9),
  turn: 'learner',
  items: [
    { kind: 'date', at: '2026-12-20T09:30:00.000Z' },
    { kind: 'message', role: 'tutor', text: 'Te propongo moves.' },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Vale.' }] },
    { kind: 'event', text: 'Lesson 1 finished' },
    { kind: 'activity', id: 't1', label: 'Feedback saved', status: 'done' },
    { kind: 'message', role: 'tutor', text: SUMMARY },
  ],
  queued: [],
})

const LIVE = new Transcript({
  seq: Seq.make(12),
  turn: 'learner',
  items: [{ kind: 'message', role: 'tutor', text: 'Te propongo borrowing.' }],
  queued: [],
  previous: { sessionId: S1, lesson: LessonNumber.make(1) },
})

// Lesson 1's session holds 3 of the learner's and the tutor's messages.
const FOLD_ROW = 'Lesson 1 conversation · 3 messages'

const LESSON_2_SESSION = new Transcript({
  seq: Seq.make(11),
  turn: 'learner',
  items: [
    { kind: 'date', at: '2026-12-20T11:00:00.000Z' },
    { kind: 'message', role: 'tutor', text: 'Te propongo borrowing.' },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Vale.' }] },
    { kind: 'activity', id: 't2', label: 'Wrote lesson 2', status: 'done' },
    { kind: 'message', role: 'tutor', text: 'Lista.' },
    { kind: 'failure', failure: 'connection', retryAt: null },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Gracias.' }] },
  ],
  queued: [],
})

const AUTH_FAILED = new Transcript({
  ...LIVE,
  items: [...LIVE.items, { kind: 'failure', failure: 'auth', retryAt: null }],
})

const LONG_LIVE = new Transcript({
  ...LIVE,
  items: [
    ...LIVE.items,
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: '¿Con structs?' }] },
    { kind: 'message', role: 'tutor', text: 'Sí, y con slices.' },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Vale.' }] },
    { kind: 'message', role: 'tutor', text: 'Empezamos.' },
  ],
})

const QUEUED_LIVE = new Transcript({
  ...LIVE,
  turn: 'tutor',
  queued: [
    {
      id: QueuedMessageId.make('5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b'),
      segments: [{ _tag: 'Text', text: '¿Con structs?' }],
      from: 'learner',
      lessonFinished: null,
    },
  ],
})

const HINT = 'Select text in a lesson, the Mission or a reference, then press ⌘L'

const CLOSED_ON_YOUR_TURN = "This conversation is closed. Lesson 2's chat is live, your turn."

const SUMMED_UP = ['Feedback is in', 'Your tutor also summed it up in the chat.']

const BORROWS_SUMMARY: LessonSummary = {
  number: LessonNumber.make(4),
  status: 'published',
  title: 'Préstamos mutables y Vec',
  objective: 'Predecir cuándo un préstamo impide modificar un vector.',
  duration: 20,
  warmup: null,
}

const BORROWS: Lesson = {
  ...LESSON,
  number: LessonNumber.make(4),
  title: 'Préstamos mutables y Vec',
  objective: 'Predecir cuándo un préstamo impide modificar un vector.',
  duration: 20,
  blocks: [
    {
      _tag: 'Prose',
      markdown:
        'Por eso `push` pide `&mut self`: mientras exista una referencia compartida a un elemento, el compilador no te deja modificar el vector.',
    },
    {
      _tag: 'Quiz',
      id: 'w1',
      warmup: true,
      question: '¿Compila `let primero = &v[0];` antes de `v.push(4)`?',
      attempts: 2,
      options: [{ text: 'Sí' }, { text: 'No' }],
      picks: [],
      reveal: null,
    },
  ],
}

const SHARED = 'mientras exista una referencia compartida'

const FIRST = 'let primero = &v[0];'

// From the prose that opens lesson 1.
const OWNER = 'Each value has one owner'

function lessonOf(...blocks: ReadonlyArray<LessonBlock>): Lesson {
  return { ...LESSON, blocks: [LESSON.blocks[0] as LessonBlock, ...blocks] }
}

function quizLesson(...quizzes: ReadonlyArray<QuizBlock>): Lesson {
  return { ...LESSON, blocks: [LESSON.blocks[0] as Api.LessonBlockDto, ...quizzes] }
}

function draftOf(blocks: ReadonlyArray<Api.LessonBlockDto>): Api.DojoEventDto {
  return {
    _tag: 'DraftUpdated',
    dojoId: RUST,
    number: LessonNumber.make(1),
    title: 'Ownership and borrowing',
    blocks,
  }
}

describe('LessonPage', () => {
  describe('given lesson 1 published', () => {
    it('should render each of its blocks, the practice ones numbered, the quiz answerable', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })

      // When
      const heading = await screen.findByRole('heading', {
        level: 1,
        name: 'Ownership and borrowing',
      })

      // Then
      const main = screen.getByRole('main')
      const code = main.querySelector<HTMLElement>('[data-slot="code-block"]')
      const panels = [...main.querySelectorAll<HTMLElement>('[data-slot="practice-panel"]')]
      expect({
        heading: heading.textContent,
        objective: screen.getByText(LESSON.objective).textContent,
        math: main.querySelector('.katex') !== null,
        diagram: main.querySelector('[data-slot="mermaid-diagram"]')?.getAttribute('data-source'),
        code: code === null ? null : codeOf(code),
        panels: panels.map((panel) => ({
          number: panel.querySelector('[data-slot="practice-panel-number"]')?.textContent,
          head: panel.querySelector('[data-slot="practice-panel-head"]')?.textContent,
          options: within(panel)
            .queryAllByRole('button')
            .map((option) => ({
              text: option.textContent,
              disabled: (option as HTMLButtonElement).disabled,
            })),
        })),
        figure: main.querySelector('[data-slot="custom-figure"]')?.textContent,
      }).toEqual({
        heading: 'Ownership and borrowing',
        objective: 'Predict when a value moves and when it is borrowed.',
        math: true,
        diagram: DIAGRAM,
        code: { text: 'fn main() { let s = String::from("hi"); }', copy: 'Copy code' },
        panels: [
          {
            number: '01',
            head: 'Quiz1 try left',
            options: [
              { text: '1Moves it, so a is invalid', disabled: false },
              { text: '2Copies it, so both stay valid', disabled: false },
              { text: '3Borrows it until b drops', disabled: false },
            ],
          },
          {
            number: '02',
            head: 'Recall in codeRust',
            options: [{ text: 'Show solution', disabled: true }],
          },
          { number: '03', head: 'InteractiveNot answered', options: [] },
        ],
        figure: 'Interactive figure',
      })
      expect(within(panels[0] as HTMLElement).getByText(/What does/).textContent).toEqual(
        'What does let b = a; do to a String named a?',
      )
    })
  })

  describe('given lesson 1 published, whose file no longer reads', () => {
    it('should say so, and show the lesson once the tutor publishes it again', async () => {
      // Given
      const { emit, setPublished } = renderAt(`/dojos/${RUST}/lessons/1/`, {
        lessons: [PUBLISHED],
      })
      expect(await screen.findByText(UNREADABLE)).toBeDefined()

      // When
      setPublished([LESSON])
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Ownership and borrowing' }),
      ).toBeDefined()
      expect(screen.queryByText(UNREADABLE)).toBeNull()
    })
  })

  describe('given lesson 1 published, with an answer block and a figure', () => {
    it('should run each block in a sandboxed frame served from its own scheme', async () => {
      // Given
      fakeBlockFrames()

      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })

      // Then
      const frame = await screen.findByTitle('Interactive: order')
      expect({
        tag: frame.tagName,
        sandbox: frame.getAttribute('sandbox'),
        src: frame.getAttribute('src'),
        title: frame.getAttribute('title'),
      }).toEqual({
        tag: 'IFRAME',
        sandbox: 'allow-scripts',
        src: `dojo-block://${RUST}/1/order`,
        title: 'Interactive: order',
      })
    })

    it('should size each frame to the height its block reports, 40px at least', async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })
      const order = await screen.findByTitle('Interactive: order')
      const stack = screen.getByTitle('Interactive: stack')
      frames.load(order)
      frames.load(stack)

      // When
      frames.post(order, { dojo: 'height', value: 190 })
      frames.post(stack, { dojo: 'height', value: 12 })

      // Then
      expect([order.style.height, stack.style.height]).toEqual(['190px', '40px'])
    })

    it('should ignore a height posted from another window', async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)
      frames.post(order, { dojo: 'height', value: 190 })

      // When
      frames.postFromElsewhere({ dojo: 'height', value: 500 })

      // Then
      expect(order.style.height).toEqual('190px')
    })

    it('should show the answer block as a numbered panel headed Interactive, not answered', async () => {
      // Given
      fakeBlockFrames()

      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })

      // Then
      const frame = await screen.findByTitle('Interactive: order')
      const panel = frame.closest<HTMLElement>('[data-slot="practice-panel"]')
      expect({
        number: panel?.querySelector('[data-slot="practice-panel-number"]')?.textContent,
        head: panel?.querySelector('[data-slot="practice-panel-head"]')?.textContent,
      }).toEqual({ number: '03', head: 'InteractiveNot answered' })
    })

    it('should caption the figure under its frame, with a Reload that loads it afresh', async () => {
      // Given
      const user = userEvent.setup()
      fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })
      const frame = await screen.findByTitle('Interactive: stack')
      const figure = frame.closest('figure') as HTMLElement
      const caption = figure.querySelector('figcaption') as HTMLElement
      const reload = within(caption).getByRole('button', { name: 'Reload' })

      // When
      await user.click(reload)

      // Then
      // The click closed the tooltip under the pointer; it opens again on a fresh hover.
      await user.unhover(reload)
      await user.hover(reload)
      const tip = (await tooltip()).textContent
      expect({
        caption: caption.textContent,
        under: Boolean(frame.compareDocumentPosition(caption) & Node.DOCUMENT_POSITION_FOLLOWING),
        tooltip: tip,
        reloaded: screen.getByTitle('Interactive: stack') !== frame,
      }).toEqual({ caption: 'Interactive figure', under: true, tooltip: 'Reload', reloaded: true })
    })

    it("should hold a reloading figure's last height in a skeleton until it reports again", async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })
      const first = await screen.findByTitle('Interactive: stack')
      const figure = first.closest('figure') as HTMLElement
      frames.load(first)
      frames.post(first, { dojo: 'height', value: 190 })
      const shown = skeletonOf(figure)

      // When
      await user.click(within(figure).getByRole('button', { name: 'Reload' }))

      // Then
      const reloading = skeletonOf(figure)
      const second = screen.getByTitle('Interactive: stack')
      frames.load(second)
      frames.post(second, { dojo: 'height', value: 150 })
      expect({ shown, reloading, reported: skeletonOf(figure) }).toEqual({
        shown: null,
        reloading: '190px',
        reported: null,
      })
    })

    it('should reload every block in the new theme when the system turns dark', async () => {
      // Given
      const system = fakeColorScheme('light')
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [PUBLISHED], published: [LESSON] })
      const before = [
        await screen.findByTitle('Interactive: order'),
        screen.getByTitle('Interactive: stack'),
      ]
      for (const frame of before) frames.load(frame)

      // When
      act(() => system.change('dark'))

      // Then
      const after = await waitFor(() => {
        const current = [
          screen.getByTitle('Interactive: order'),
          screen.getByTitle('Interactive: stack'),
        ]
        expect(current.some((frame) => before.includes(frame))).toEqual(false)
        return current
      })
      for (const frame of after) frames.load(frame)
      const DARK_INIT = { dojo: 'init', answer: null, state: null, readOnly: false, theme: 'dark' }
      expect({
        before: before.map(frames.received),
        after: after.map(frames.received),
      }).toEqual({
        before: [[{ ...DARK_INIT, theme: 'light' }], [{ ...DARK_INIT, theme: 'light' }]],
        after: [[DARK_INIT], [DARK_INIT]],
      })
    })
  })

  describe('given lesson 1 open, with a block that reports an error', () => {
    it("should say the block didn't load, with the error, Reload and Tell your tutor", async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      frames.load(order)

      // When
      frames.post(order, { dojo: 'error', message: STEPS_ERROR })

      // Then
      expect(brokenOf(panel)).toEqual({
        title: "This interactive block didn't load",
        note: 'The rest of the lesson is fine. The tutor can fix it if you tell it what happened.',
        error: STEPS_ERROR,
        buttons: ['Reload', 'Tell your tutor'],
        frame: null,
      })
    })

    it('should load it afresh on Reload, showing it once it reports its height', async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const first = await screen.findByTitle('Interactive: order')
      const panel = first.closest('[data-slot="practice-panel"]') as HTMLElement
      frames.load(first)
      frames.post(first, { dojo: 'height', value: 190 })
      frames.post(first, { dojo: 'error', message: STEPS_ERROR })

      // When
      await user.click(within(panel).getByRole('button', { name: 'Reload' }))

      // Then
      const reloading = { broken: brokenOf(panel), skeleton: skeletonOf(panel) }
      const second = within(panel).getByTitle('Interactive: order')
      frames.load(second)
      frames.post(second, { dojo: 'height', value: 150 })
      expect({
        reloading,
        fresh: second !== first,
        shown: {
          broken: brokenOf(panel),
          skeleton: skeletonOf(panel),
          height: second.style.height,
        },
      }).toEqual({
        reloading: { broken: null, skeleton: '190px' },
        fresh: true,
        shown: { broken: null, skeleton: null, height: '150px' },
      })
    })

    it('should put the error in the composer as a passage from the block, on Tell your tutor', async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const composer = await screen.findByRole('textbox', { name: 'Message your tutor' })
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      frames.load(order)
      frames.post(order, { dojo: 'error', message: STEPS_ERROR })

      // When
      await user.click(within(panel).getByRole('button', { name: 'Tell your tutor' }))

      // Then
      await user.hover(await composerToken(0))
      expect({
        tooltip: (await tooltip()).textContent,
        focused: document.activeElement === composer,
      }).toEqual({ tooltip: `Lesson 1, interactive 02: ${STEPS_ERROR}`, focused: true })
    })
  })

  describe('given lesson 1 open, with a block whose web link the learner clicks', () => {
    it('should open the link in the system browser', async () => {
      // Given
      const frames = fakeBlockFrames()
      fakeUserActivation(true)
      const { opened } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      await frames.post(order, { dojo: 'open', url: 'https://example.com/docs' })

      // Then
      await waitFor(() => expect(opened()).toEqual(['https://example.com/docs']))
    })
  })

  describe('given lesson 1 open, with a block that posts a link on its own', () => {
    it('should skip opening it', async () => {
      // Given
      const frames = fakeBlockFrames()
      fakeUserActivation(false)
      const { opened } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      await frames.post(order, { dojo: 'open', url: 'https://example.com/docs' })

      // Then
      await settle()
      expect(opened()).toEqual([])
    })
  })

  describe('given lesson 1 open, with a block that posts a link to anything but the web', () => {
    it('should skip opening it', async () => {
      // Given
      const frames = fakeBlockFrames()
      fakeUserActivation(true)
      const { opened } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      await frames.post(order, { dojo: 'open', url: 'file:///etc/passwd' })

      // Then
      await settle()
      expect(opened()).toEqual([])
    })
  })

  describe('given lesson 1 open, with the focus in a block where the learner presses ⌘↵', () => {
    it('should ask first, as ⌘↵ pressed in the lesson does', async () => {
      // Given
      const frames = fakeBlockFrames()
      fakeUserActivation(true)
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      await findClosing()
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      await frames.post(order, ENTER_SHORTCUT)

      // Then
      expect(dialogOf(await screen.findByRole('alertdialog')).title).toEqual('Finish lesson 1?')
    })
  })

  describe('given lesson 1 open, with a block that posts a shortcut on its own', () => {
    it('should ignore it', async () => {
      // Given
      const frames = fakeBlockFrames()
      fakeUserActivation(false)
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      await findClosing()
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      await frames.post(order, ENTER_SHORTCUT)

      // Then
      await settle()
      expect(screen.queryByRole('alertdialog')).toEqual(null)
    })
  })

  describe('given lesson 1 open, with a block that never reports its height', () => {
    it("should say the block didn't load 5 seconds after it loaded", async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      vi.useFakeTimers()
      frames.load(order)
      await act(() => vi.advanceTimersByTimeAsync(4999))
      const waiting = brokenOf(panel)

      // When
      await act(() => vi.advanceTimersByTimeAsync(1))

      // Then
      expect({ waiting, broken: brokenOf(panel)?.error }).toEqual({
        waiting: null,
        broken: "The block didn't report its size within 5 seconds.",
      })
    })

    it('should keep a block that reports its height within the 5 seconds', async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      vi.useFakeTimers()
      frames.load(order)
      await act(() => vi.advanceTimersByTimeAsync(4000))
      frames.post(order, { dojo: 'height', value: 190 })

      // When
      await act(() => vi.advanceTimersByTimeAsync(10_000))

      // Then
      expect({ broken: brokenOf(panel), height: order.style.height }).toEqual({
        broken: null,
        height: '190px',
      })
    })
  })

  describe('given lesson 1 open, with a block whose frame never loads', () => {
    it("should say the block didn't load 30 seconds after it was shown", async () => {
      // Given
      // The 30 seconds start as the frame mounts, so the clock is fake from the first render;
      // it still moves with real time, which the queries wait on.
      vi.useFakeTimers({ shouldAdvanceTime: true })
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      await act(() => vi.advanceTimersByTimeAsync(29_000))
      const waiting = brokenOf(panel)

      // When
      await act(() => vi.advanceTimersByTimeAsync(1_000))

      // Then
      expect({ waiting, broken: brokenOf(panel)?.error }).toEqual({
        waiting: null,
        broken: "The block didn't load within 30 seconds.",
      })
    })

    it('should keep a block that shows within the 30 seconds', async () => {
      // Given
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const order = await screen.findByTitle('Interactive: order')
      const panel = order.closest('[data-slot="practice-panel"]') as HTMLElement
      await act(() => vi.advanceTimersByTimeAsync(20_000))
      frames.load(order)
      frames.post(order, { dojo: 'height', value: 190 })

      // When
      await act(() => vi.advanceTimersByTimeAsync(20_000))

      // Then
      expect({ broken: brokenOf(panel), height: order.style.height }).toEqual({
        broken: null,
        height: '190px',
      })
    })
  })

  describe('given lesson 1 open, with an answer block and a figure that broke', () => {
    it('should load the answer block afresh once the tutor republishes it with new HTML', async () => {
      // Given
      const frames = fakeBlockFrames()
      const { emit, setPublished } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const broken = await screen.findByTitle('Interactive: order')
      const panel = broken.closest('[data-slot="practice-panel"]') as HTMLElement
      frames.load(broken)
      frames.post(broken, { dojo: 'error', message: STEPS_ERROR })

      // When
      setPublished(customBlocks('8c4c0e50').published)
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      const fresh = await within(panel).findByTitle('Interactive: order')
      expect({ broken: brokenOf(panel), fresh: fresh !== broken }).toEqual({
        broken: null,
        fresh: true,
      })
    })

    it('should load the figure afresh once the tutor republishes it with new HTML', async () => {
      // Given
      const frames = fakeBlockFrames()
      const { emit, setPublished } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const broken = await screen.findByTitle('Interactive: fig')
      const figure = broken.closest('figure') as HTMLElement
      frames.load(broken)
      frames.post(broken, { dojo: 'error', message: STEPS_ERROR })

      // When
      setPublished(customBlocks('8c4c0e50').published)
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      const fresh = await within(figure).findByTitle('Interactive: fig')
      expect({ broken: brokenOf(figure), fresh: fresh !== broken }).toEqual({
        broken: null,
        fresh: true,
      })
    })

    it("should offer one Reload in the broken figure, and its caption's again once it reloads", async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      const first = await screen.findByTitle('Interactive: fig')
      const figure = first.closest('figure') as HTMLElement
      frames.load(first)
      frames.post(first, { dojo: 'error', message: STEPS_ERROR })
      const whileBroken = buttonsOf(figure)
      const notice = figure.querySelector('[data-slot="broken-block"]') as HTMLElement

      // When
      await user.click(within(notice).getByRole('button', { name: 'Reload' }))

      // Then
      const second = within(figure).getByTitle('Interactive: fig')
      frames.load(second)
      frames.post(second, { dojo: 'height', value: 150 })
      expect({ whileBroken, reloaded: buttonsOf(figure) }).toEqual({
        whileBroken: ['Reload', 'Tell your tutor'],
        reloaded: ['Reload'],
      })
    })
  })

  describe('given lesson 1 open, with a figure whose caption the learner selects', () => {
    it("should send the passage as the figure's", async () => {
      // Given
      const user = userEvent.setup()
      fakeBlockFrames()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      await focusedComposer()
      await screen.findByTitle('Interactive: fig')
      select('Interactive figure')
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)

      // When
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: 'Interactive figure',
              source: { _tag: 'LessonBlock', lesson: 1, blockId: 'fig', label: 'figure' },
            },
          ],
        },
      ])
    })
  })

  describe('given lesson 1 open, with a figure that asks about something', () => {
    it('should send it to the tutor as a passage from the figure', async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/1/`, customBlocks())
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      const fig = await screen.findByTitle('Interactive: fig')
      frames.load(fig)
      frames.post(fig, { dojo: 'ask', text: '¿Por qué crece al doble?' })
      await composerToken(0)

      // When
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: '¿Por qué crece al doble?',
              source: { _tag: 'LessonBlock', lesson: 1, blockId: 'fig', label: 'figure' },
            },
          ],
        },
      ])
    })
  })

  describe('given lesson 1 published, its answer block answered and in a UI state', () => {
    it('should start the block with its answer and state', async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...ORDER, value: [0, 1, 2, 3], state: { step: 2 } })),
      )
      const order = await screen.findByTitle('Interactive: order')

      // When
      frames.load(order)

      // Then
      expect(frames.received(order)).toEqual([
        { dojo: 'init', answer: [0, 1, 2, 3], state: { step: 2 }, readOnly: false, theme: 'light' },
      ])
    })

    it('should say it is answered, with a check', async () => {
      // Given
      fakeBlockFrames()

      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf({ ...ORDER, value: [0, 1] })))

      // Then
      const order = await screen.findByTitle('Interactive: order')
      expect(customHead(order)).toEqual({ text: 'InteractiveAnswered', check: true, lock: false })
    })
  })

  describe('given lesson 1 published, its answer block untouched, and a figure', () => {
    it('should save the answer the block records and say it is answered, with a check', async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedAnswers } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf(ORDER, STACK)),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      frames.post(order, { dojo: 'answer', value: [3, 1, 0, 2] })

      // Then
      await waitFor(() => expect(customHead(order).text).toEqual('InteractiveAnswered'))
      expect({ saved: savedAnswers(), head: customHead(order) }).toEqual({
        saved: [{ dojoId: RUST, number: 1, blockId: 'order', value: [3, 1, 0, 2] }],
        head: { text: 'InteractiveAnswered', check: true, lock: false },
      })
    })

    it("should save the block's UI state once it pauses for 300 ms, the last one only", async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedStates } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf(ORDER, STACK)),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)
      vi.useFakeTimers()

      // When
      frames.post(order, { dojo: 'state', value: { step: 1 } })
      await act(() => vi.advanceTimersByTimeAsync(200))
      frames.post(order, { dojo: 'state', value: { step: 2 } })
      await act(() => vi.advanceTimersByTimeAsync(200))
      frames.post(order, { dojo: 'state', value: { step: 3 } })
      await act(() => vi.advanceTimersByTimeAsync(299))
      const paused = savedStates()
      await act(() => vi.advanceTimersByTimeAsync(1))
      await act(() => vi.advanceTimersByTimeAsync(50))

      // Then
      expect({ paused, saved: savedStates() }).toEqual({
        paused: [],
        saved: [{ dojoId: RUST, number: 1, blockId: 'order', value: { step: 3 } }],
      })
    })

    it("should save the figure's UI state too", async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedStates } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf(ORDER, STACK)),
      )
      const stack = await screen.findByTitle('Interactive: stack')
      frames.load(stack)

      // When
      frames.post(stack, { dojo: 'state', value: { zoom: 2 } })

      // Then
      await waitFor(() =>
        expect(savedStates()).toEqual([
          { dojoId: RUST, number: 1, blockId: 'stack', value: { zoom: 2 } },
        ]),
      )
    })

    it('should reload the answer block read-only once the learner finishes, leaving the figure live', async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(ORDER, STACK)))
      const order = await screen.findByTitle('Interactive: order')
      const stack = screen.getByTitle('Interactive: stack')
      frames.load(order)
      frames.load(stack)
      frames.post(order, { dojo: 'answer', value: [3, 1, 0, 2] })
      await waitFor(() => expect(customHead(order).text).toEqual('InteractiveAnswered'))

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: "I'm done" }),
      )

      // Then
      await screen.findByText('Your tutor is reviewing your answers')
      const reloaded = screen.getByTitle('Interactive: order')
      frames.load(reloaded)
      expect({
        reloaded: reloaded !== order,
        init: frames.received(reloaded),
        head: customHead(reloaded),
        figure: screen.getByTitle('Interactive: stack') === stack,
        figureInit: frames.received(stack),
      }).toEqual({
        reloaded: true,
        init: [{ ...INIT, answer: [3, 1, 0, 2], readOnly: true }],
        head: { text: 'InteractiveRead-only', check: false, lock: true },
        figure: true,
        figureInit: [INIT],
      })
    })
  })

  describe('given lesson 1 published, its answer block answered, whose lesson file turns unreadable', () => {
    it("should say the new answer isn't saved and save it once the file reads again", async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedAnswers, setUnreadable } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...ORDER, value: [0, 1, 2, 3] }, STACK)),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)
      vi.useFakeTimers()
      setUnreadable(true)

      // When
      frames.post(order, { dojo: 'answer', value: [3, 1, 0, 2] })
      await act(() => vi.advanceTimersByTimeAsync(50))
      const failed = customHead(order).text
      setUnreadable(false)
      await act(() => vi.advanceTimersByTimeAsync(3050))

      // Then
      expect({ failed, saved: savedAnswers(), head: customHead(order).text }).toEqual({
        failed: 'InteractiveNot saved, trying again',
        saved: [{ dojoId: RUST, number: 1, blockId: 'order', value: [3, 1, 0, 2] }],
        head: 'InteractiveAnswered',
      })
    })

    it('should save the new answer first when the learner finishes once the file reads again', async () => {
      // Given
      const user = userEvent.setup()
      const frames = fakeBlockFrames()
      const { savedAnswers, finished, setUnreadable } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...ORDER, value: [0, 1, 2, 3] }, STACK)),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)
      setUnreadable(true)
      frames.post(order, { dojo: 'answer', value: [3, 1, 0, 2] })
      await waitFor(() =>
        expect(customHead(order).text).toEqual('InteractiveNot saved, trying again'),
      )
      setUnreadable(false)

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: "I'm done" }),
      )

      // Then
      await screen.findByText('Your tutor is reviewing your answers')
      const reloaded = screen.getByTitle('Interactive: order')
      frames.load(reloaded)
      expect({
        saved: savedAnswers(),
        finished: finished(),
        init: frames.received(reloaded),
      }).toEqual({
        saved: [{ dojoId: RUST, number: 1, blockId: 'order', value: [3, 1, 0, 2] }],
        finished: true,
        init: [{ ...INIT, answer: [3, 1, 0, 2], readOnly: true }],
      })
    })

    it('should bring the new answer back and load the block again once it saves', async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedAnswers, setUnreadable, go } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...ORDER, value: [0, 1, 2, 3] }, STACK)),
      )
      const leaving = await screen.findByTitle('Interactive: order')
      frames.load(leaving)
      setUnreadable(true)
      frames.post(leaving, { dojo: 'answer', value: [3, 1, 0, 2] })
      await waitFor(() =>
        expect(customHead(leaving).text).toEqual('InteractiveNot saved, trying again'),
      )
      await go(`/dojos/${RUST}/`)
      await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
      // The save on mount fails and waits to try again, so the clock is fake from then on.
      vi.useFakeTimers({ shouldAdvanceTime: true })
      await go(`/dojos/${RUST}/lessons/1/`)
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)
      await waitFor(() =>
        expect(customHead(order).text).toEqual('InteractiveNot saved, trying again'),
      )

      // When
      setUnreadable(false)
      await act(() => vi.advanceTimersByTimeAsync(3050))

      // Then
      // Main served the first page with the answer it held then, which the block's scripts read.
      const reloaded = screen.getByTitle('Interactive: order')
      frames.load(reloaded)
      expect({
        init: frames.received(order),
        saved: savedAnswers(),
        reloaded: reloaded !== order,
        reloadedInit: frames.received(reloaded),
        head: customHead(reloaded).text,
      }).toEqual({
        init: [{ ...INIT, answer: [3, 1, 0, 2] }],
        saved: [{ dojoId: RUST, number: 1, blockId: 'order', value: [3, 1, 0, 2] }],
        reloaded: true,
        reloadedInit: [{ ...INIT, answer: [3, 1, 0, 2] }],
        head: 'InteractiveAnswered',
      })
    })
  })

  describe('given lesson 1 finished, with an answer block and a figure', () => {
    it('should start the answer block read-only and the figure live', async () => {
      // Given
      const frames = fakeBlockFrames()
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({ ...lessonOf({ ...ORDER, value: [3, 1, 0, 2] }, STACK), finished: true }),
      )
      const order = await screen.findByTitle('Interactive: order')
      const stack = screen.getByTitle('Interactive: stack')

      // When
      frames.load(order)
      frames.load(stack)

      // Then
      expect({
        order: frames.received(order),
        stack: frames.received(stack),
        head: customHead(order),
      }).toEqual({
        order: [{ ...INIT, answer: [3, 1, 0, 2], readOnly: true }],
        stack: [INIT],
        head: { text: 'InteractiveRead-only', check: false, lock: true },
      })
    })

    it("should still save the answer block's UI state", async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedStates } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({ ...lessonOf(ORDER, STACK), finished: true }),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      frames.post(order, { dojo: 'state', value: { step: 3 } })

      // Then
      await waitFor(() =>
        expect(savedStates()).toEqual([
          { dojoId: RUST, number: 1, blockId: 'order', value: { step: 3 } },
        ]),
      )
    })

    it('should drop an answer the block still sends', async () => {
      // Given
      const frames = fakeBlockFrames()
      const { savedAnswers } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({ ...lessonOf(ORDER, STACK), finished: true }),
      )
      const order = await screen.findByTitle('Interactive: order')
      frames.load(order)

      // When
      frames.post(order, { dojo: 'answer', value: [1] })
      await settle()

      // Then
      expect({ saved: savedAnswers(), head: customHead(order).text }).toEqual({
        saved: [],
        head: 'InteractiveRead-only',
      })
    })
  })

  describe('given lesson 1 reviewed, with feedback on its answer block', () => {
    it("should show the feedback as the block's footer", async () => {
      // Given
      fakeBlockFrames()

      // When
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({
          ...lessonOf({ ...ORDER, value: [3, 1, 0, 2] }, STACK),
          finished: true,
          feedback: { order: { verdict: 'partial', comment: 'Copias antes de reservar.' } },
        }),
      )

      // Then
      await screen.findByTitle('Interactive: order')
      expect(footers()).toEqual(['Partial. Copias antes de reservar.'])
    })
  })

  describe('given a published quiz with two attempts', () => {
    it('should show the tries left', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(quizLesson(MOVES)))

      // When
      const quiz = await findQuiz(0)

      // Then
      expect(quizState(quiz)).toEqual({
        head: 'Quiz2 tries left',
        options: [
          { text: '1Moves it, so a is invalid', state: 'idle', mark: null, disabled: false },
          { text: '2Copies it, so both stay valid', state: 'idle', mark: null, disabled: false },
          { text: '3Borrows it until b drops', state: 'idle', mark: null, disabled: false },
        ],
        why: [],
      })
    })

    it('should mark a wrong pick, explaining nothing, with one try left', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(quizLesson(MOVES)))
      const quiz = await findQuiz(0)

      // When
      await user.click(within(quiz).getByRole('button', { name: /Copies it/ }))

      // Then
      await waitFor(() =>
        expect(quizState(quiz)).toEqual({
          head: 'Quiz1 try left',
          options: [
            { text: '1Moves it, so a is invalid', state: 'idle', mark: null, disabled: false },
            {
              text: '2Copies it, so both stay valid',
              state: 'spent',
              mark: 'Wrong',
              disabled: true,
            },
            { text: '3Borrows it until b drops', state: 'idle', mark: null, disabled: false },
          ],
          why: [],
        }),
      )
    })

    it('should reveal the answer once the learner gets it on the second try', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(quizLesson(MOVES)))
      const quiz = await findQuiz(0)
      await user.click(within(quiz).getByRole('button', { name: /Copies it/ }))
      await within(quiz).findByText('1 try left')

      // When
      await user.click(within(quiz).getByRole('button', { name: /Moves it/ }))

      // Then
      await waitFor(() =>
        expect(quizState(quiz)).toEqual({
          head: 'QuizGot it on try 2',
          options: [
            {
              text: '1Moves it, so a is invalidWhy: String is not Copy, so the value moves.',
              state: 'correct',
              mark: 'Correct',
              disabled: true,
            },
            {
              text: '2Copies it, so both stay validWhy not: Only Copy types are copied.',
              state: 'wrong',
              mark: 'Wrong',
              disabled: true,
            },
            { text: '3Borrows it until b drops', state: 'idle', mark: null, disabled: true },
          ],
          why: [
            'Why: String is not Copy, so the value moves.',
            'Why not: Only Copy types are copied.',
          ],
        }),
      )
      expect(within(quiz).getByText('Assignment moves unless the type is Copy.')).toBeDefined()
    })
  })

  describe('given a published quiz the learner missed', () => {
    it('should show it as it was left', async () => {
      // Given
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [1, 2], reveal: MOVES_KEY })),
      )

      // When
      const quiz = await findQuiz(0)

      // Then
      expect(quizState(quiz)).toEqual({
        head: 'QuizMissed',
        options: [
          {
            text: '1Moves it, so a is invalidWhy: String is not Copy, so the value moves.',
            state: 'correct',
            mark: 'Correct',
            disabled: true,
          },
          {
            text: '2Copies it, so both stay validWhy not: Only Copy types are copied.',
            state: 'wrong',
            mark: 'Wrong',
            disabled: true,
          },
          { text: '3Borrows it until b drops', state: 'wrong', mark: 'Wrong', disabled: true },
        ],
        why: [
          'Why: String is not Copy, so the value moves.',
          'Why not: Only Copy types are copied.',
        ],
      })
    })
  })

  describe('given a published quiz got on the first try', () => {
    it('should say the learner got it', async () => {
      // Given
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY })),
      )

      // When
      const quiz = await findQuiz(0)

      // Then
      expect(quizState(quiz).head).toEqual('QuizGot it')
    })
  })

  describe('given a quiz got and an untouched one after it', () => {
    it('should pick an option of the untouched quiz with its number key', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      const second = await findQuiz(1)
      await user.click(screen.getByRole('heading', { level: 1 }))

      // When
      await user.keyboard('1')

      // Then
      await waitFor(() => expect(quizState(second).head).toEqual('QuizGot it'))
    })

    it("should pick an option with a number key that types a symbol, as AZERTY's does", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      const second = await findQuiz(1)
      await user.click(screen.getByRole('heading', { level: 1 }))

      // When
      fireEvent.keyDown(document.activeElement ?? window, { key: '&', code: 'Digit1' })

      // Then
      await waitFor(() => expect(quizState(second).head).toEqual('QuizGot it'))
    })

    it('should ignore a number key pressed in an open dialog', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      await findQuiz(1)
      await user.click(await switcher())
      await screen.findByRole('dialog', { name: 'Dojos' })

      // When
      await user.keyboard('1')

      // Then
      await settle()
      expect(picks()).toEqual({ w1: [0], w2: [] })
    })

    it('should ignore a number key beyond the options', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      await findQuiz(1)
      await user.click(screen.getByRole('heading', { level: 1 }))

      // When
      await user.keyboard('3')

      // Then
      await settle()
      expect(picks()).toEqual({ w1: [0], w2: [] })
    })

    it('should ignore a number key typed in a text field', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      await findQuiz(1)
      await user.click(await screen.findByRole('textbox', { name: 'Message your tutor' }))

      // When
      await user.keyboard('1')

      // Then
      await settle()
      expect(picks()).toEqual({ w1: [0], w2: [] })
    })

    it('should ignore a number key pressed in the dialog asking to finish', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      await findQuiz(1)
      await user.click(screen.getByRole('heading', { level: 1 }))
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await screen.findByRole('alertdialog')

      // When
      await user.keyboard('1')

      // Then
      await settle()
      expect({ picks: picks(), asking: screen.queryByRole('alertdialog') !== null }).toEqual({
        picks: { w1: [0], w2: [] },
        asking: true,
      })
    })

    it('should scroll to the open quiz when it is off screen, and pick on the next press', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      const second = await findQuiz(1)
      let top = window.innerHeight + 400
      second.getBoundingClientRect = () => DOMRect.fromRect({ y: top, width: 600, height: 300 })
      const scrolled: Array<Element> = []
      second.scrollIntoView = () => {
        scrolled.push(second)
        top = 80
      }
      await user.click(screen.getByRole('heading', { level: 1 }))

      // When
      await user.keyboard('1')
      await settle()
      const afterFirst = { picks: picks(), scrolled: scrolled.length }
      await user.keyboard('1')

      // Then
      await waitFor(() => expect(quizState(second).head).toEqual('QuizGot it'))
      expect({ afterFirst, scrolled: scrolled.length }).toEqual({
        afterFirst: { picks: { w1: [0], w2: [] }, scrolled: 1 },
        scrolled: 1,
      })
    })

    it('should ignore a number key held with ⌘', async () => {
      // Given
      const user = userEvent.setup()
      const { picks } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(quizLesson({ ...MOVES, picks: [0], reveal: MOVES_KEY }, COPIES)),
      )
      await findQuiz(1)
      await user.click(screen.getByRole('heading', { level: 1 }))

      // When
      await user.keyboard('{Meta>}1{/Meta}')

      // Then
      await settle()
      expect(picks()).toEqual({ w1: [0], w2: [] })
    })
  })

  describe('given a published code freeform block left empty', () => {
    it('should lock the solution until the learner writes something', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1)))

      // When
      const panel = await findPanel(0)

      // Then
      expect(freeformState(panel)).toEqual({
        head: 'Recall in codeRust',
        answer: '',
        readOnly: false,
        reveal: 'disabled',
        hint: 'Write something first',
        solution: null,
      })
    })

    it('should save what the learner types once they pause for 500 ms', async () => {
      // Given
      const { saved } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1)))
      const answer = answerOf(await findPanel(0))
      // user-event waits on timers the fake clock would hold, so the keys go in as changes.
      vi.useFakeTimers()

      // When
      fireEvent.change(answer, { target: { value: 'a' } })
      await act(() => vi.advanceTimersByTimeAsync(300))
      fireEvent.change(answer, { target: { value: 'ab' } })
      fireEvent.change(answer, { target: { value: 'abc' } })
      await act(() => vi.advanceTimersByTimeAsync(499))
      const paused = saved()
      await act(() => vi.advanceTimersByTimeAsync(1))
      await act(() => vi.advanceTimersByTimeAsync(50))

      // Then
      expect({
        paused,
        saved: saved(),
        head: freeformState(answer.closest('section') as HTMLElement).head,
      }).toEqual({
        paused: [],
        saved: [{ dojoId: RUST, number: 1, blockId: 'f1', text: 'abc' }],
        head: 'Recall in codeRustSaved',
      })
    })

    it('should warn that revealing freezes the answer once the learner writes', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1)))
      const panel = await findPanel(0)

      // When
      await user.type(answerOf(panel), 'fn')

      // Then
      const { reveal, hint } = freeformState(panel)
      expect({ reveal, hint }).toEqual({
        reveal: 'enabled',
        hint: 'Revealing the solution freezes your answer',
      })
    })

    it('should save what is still unsaved before revealing the solution', async () => {
      // Given
      const user = userEvent.setup()
      const { saved } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1)))
      const panel = await findPanel(0)
      await user.type(answerOf(panel), 'abc')

      // When
      await user.click(within(panel).getByRole('button', { name: 'Show solution' }))

      // Then
      await waitFor(() => expect(freeformState(panel).solution).toEqual(`Solution${LEN}`))
      expect({ saved: saved(), state: freeformState(panel) }).toEqual({
        saved: [{ dojoId: RUST, number: 1, blockId: 'f1', text: 'abc' }],
        state: {
          head: 'Recall in codeRustAnswer frozen',
          answer: 'abc',
          readOnly: true,
          reveal: 'disabled',
          hint: 'Answer frozen',
          solution: `Solution${LEN}`,
        },
      })
    })

    it('should indent with 4 spaces at the cursor when the learner presses Tab', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1)))
      const answer = answerOf(await findPanel(0))
      await user.type(answer, 'ab')
      answer.setSelectionRange(1, 1)

      // When
      await user.keyboard('{Tab}')

      // Then
      expect({
        value: answer.value,
        caret: answer.selectionStart,
        focused: document.activeElement === answer,
      }).toEqual({ value: 'a    b', caret: 5, focused: true })
    })
  })

  describe('given a published code freeform block with an answer', () => {
    it('should show the solution and freeze the answer when the learner reveals it', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf({ ...F1, answer: LEN })))
      const panel = await findPanel(0)

      // When
      await user.click(within(panel).getByRole('button', { name: 'Show solution' }))

      // Then
      await waitFor(() =>
        expect(freeformState(panel)).toEqual({
          head: 'Recall in codeRustAnswer frozen',
          answer: LEN,
          readOnly: true,
          reveal: 'disabled',
          hint: 'Answer frozen',
          solution: `Solution${LEN}`,
        }),
      )
    })

    it('should say it is saved and that revealing freezes it', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf({ ...F1, answer: LEN })))

      // When
      const panel = await findPanel(0)

      // Then
      expect(freeformState(panel)).toEqual({
        head: 'Recall in codeRustSaved',
        answer: LEN,
        readOnly: false,
        reveal: 'enabled',
        hint: 'Revealing the solution freezes your answer',
        solution: null,
      })
    })
  })

  describe('given a published code freeform block saved, whose lesson file turns unreadable', () => {
    it("should say the new text isn't saved and save it once the file is readable again", async () => {
      // Given
      const { saved, setUnreadable } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: 'fn len' })),
      )
      const panel = await findPanel(0)
      vi.useFakeTimers()
      setUnreadable(true)

      // When
      fireEvent.change(answerOf(panel), { target: { value: LEN } })
      const typing = freeformState(panel).head
      await act(() => vi.advanceTimersByTimeAsync(550))
      const failed = freeformState(panel).head
      setUnreadable(false)
      await act(() => vi.advanceTimersByTimeAsync(3050))

      // Then
      expect({ typing, failed, saved: saved(), head: freeformState(panel).head }).toEqual({
        typing: 'Recall in codeRust',
        failed: 'Recall in codeRustNot saved, trying again',
        saved: [{ dojoId: RUST, number: 1, blockId: 'f1', text: LEN }],
        head: 'Recall in codeRustSaved',
      })
    })

    it("should say the lesson couldn't be finished when the learner confirms", async () => {
      // Given
      const user = userEvent.setup()
      const { finished, setUnreadable } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: LEN }, COPIES)),
      )
      await findClosing()
      setUnreadable(true)

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: "I'm done" }),
      )

      // Then
      await waitFor(async () =>
        expect(closingText(await findClosing())).toEqual([
          'End of lesson 1',
          '1 of 2 answered. Finishing freezes your answers and sends them to your tutor.',
          "The lesson couldn't be finished. Try again.",
        ]),
      )
      expect(finished()).toBe(false)
    })

    it('should save the new text first when the learner finishes once the file reads again', async () => {
      // Given
      const user = userEvent.setup()
      const { saved, finished, setUnreadable } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: 'fn len' }, COPIES)),
      )
      const panel = await findPanel(0)
      setUnreadable(true)
      fireEvent.change(answerOf(panel), { target: { value: LEN } })
      fireEvent.focusOut(answerOf(panel))
      await waitFor(() =>
        expect(freeformState(panel).head).toBe('Recall in codeRustNot saved, trying again'),
      )
      setUnreadable(false)

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: "I'm done" }),
      )

      // Then
      await screen.findByText('Your tutor is reviewing your answers')
      expect({ saved: saved(), finished: finished(), answer: answerOf(panel).value }).toEqual({
        saved: [{ dojoId: RUST, number: 1, blockId: 'f1', text: LEN }],
        finished: true,
        answer: LEN,
      })
    })

    it('should bring the new text back and save it when the learner returns to the lesson', async () => {
      // Given
      const { saved, setUnreadable, go } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: 'fn len' })),
      )
      const leaving = await findPanel(0)
      setUnreadable(true)
      fireEvent.change(answerOf(leaving), { target: { value: LEN } })
      await go(`/dojos/${RUST}/`)
      await waitFor(() => expect(screen.queryByRole('article')).toBeNull())
      setUnreadable(false)

      // When
      await go(`/dojos/${RUST}/lessons/1/`)

      // Then
      const panel = await findPanel(0)
      await waitFor(() => expect(freeformState(panel).head).toBe('Recall in codeRustSaved'))
      expect({ saved: saved(), answer: answerOf(panel).value }).toEqual({
        saved: [{ dojoId: RUST, number: 1, blockId: 'f1', text: LEN }],
        answer: LEN,
      })
    })
  })

  describe('given a published freeform block whose solution was revealed', () => {
    it('should show it as it was left', async () => {
      // Given
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: LEN, solution: LEN_SOLUTION })),
      )

      // When
      const panel = await findPanel(0)

      // Then
      expect(freeformState(panel)).toEqual({
        head: 'Recall in codeRustAnswer frozen',
        answer: LEN,
        readOnly: true,
        reveal: 'disabled',
        hint: 'Answer frozen',
        solution: `Solution${LEN}`,
      })
    })
  })

  describe('given a published freeform block of each mode', () => {
    it('should give recall a field, write a text area and code a highlighted editor', async () => {
      // Given
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf(RECALL, ESSAY, { ...F1, answer: 'fn main() {}' })),
      )

      // When
      const panels = await Promise.all([findPanel(0), findPanel(1), findPanel(2)])

      // Then
      const code = panels[2] as HTMLElement
      await waitFor(
        () =>
          expect(code.querySelector('[data-slot="code-editor"] pre.shiki')?.textContent).toEqual(
            'fn main() {}\n',
          ),
        { timeout: 3000 },
      )
      expect(
        panels.map((panel) => ({
          head: panel.querySelector('[data-slot="practice-panel-head"]')?.textContent,
          control: answerOf(panel).tagName,
          overHighlight:
            answerOf(panel).closest('[data-slot="code-editor"]')?.querySelector('pre') != null,
        })),
      ).toEqual([
        { head: 'Recall', control: 'INPUT', overHighlight: false },
        { head: 'Write', control: 'TEXTAREA', overHighlight: false },
        { head: 'Recall in codeRustSaved', control: 'TEXTAREA', overHighlight: true },
      ])
    })
  })

  describe('given lesson 1 in progress with 2 of its 3 answer-holding blocks answered', () => {
    it('should end with the closing section, counting the answers', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      const closing = await findClosing()

      // When
      await user.hover(within(closing).getByRole('button', { name: "I'm done" }))

      // Then
      expect({
        last: screen.getByRole('main').querySelector('article')?.lastElementChild === closing,
        closing: closingText(closing),
        tooltip: (await tooltip()).textContent,
      }).toEqual({
        last: true,
        closing: [
          'End of lesson 1',
          '2 of 3 answered. Finishing freezes your answers and sends them to your tutor.',
        ],
        tooltip: 'Finish the lesson (⌘↵)',
      })
    })

    it('should ask first when the learner presses ⌘↵, naming the blank block', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      await findClosing()

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      expect(dialogOf(await screen.findByRole('alertdialog'))).toEqual({
        title: 'Finish lesson 1?',
        text: 'Your answers freeze and your tutor reviews them. 1 block is blank; it goes as unanswered.',
        buttons: ['Keep studying', "I'm done"],
      })
    })

    it('should ignore ⌘↵ pressed in an open dialog', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      await findClosing()
      await user.click(await switcher())
      await screen.findByRole('dialog', { name: 'Dojos' })

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      await settle()
      expect(screen.queryByRole('alertdialog')).toBeNull()
    })

    it("should ask first when the learner clicks I'm done", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      const closing = await findClosing()

      // When
      await user.click(within(closing).getByRole('button', { name: "I'm done" }))

      // Then
      expect(
        (await screen.findByRole('alertdialog')).getAttribute('aria-labelledby'),
      ).not.toBeNull()
    })

    it('should close the question on Esc, leaving the lesson in progress', async () => {
      // Given
      const user = userEvent.setup()
      const { finished } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      await findClosing()
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await screen.findByRole('alertdialog')

      // When
      await user.keyboard('{Escape}')

      // Then
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      await settle()
      expect({ finished: finished(), closing: closingText(await findClosing()) }).toEqual({
        finished: false,
        closing: [
          'End of lesson 1',
          '2 of 3 answered. Finishing freezes your answers and sends them to your tutor.',
        ],
      })
    })

    it('should show the review on every block once the learner confirms', async () => {
      // Given
      const user = userEvent.setup()
      const { finished } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(ONE_BLANK))
      await findClosing()
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      const dialog = await screen.findByRole('alertdialog')

      // When
      await user.click(within(dialog).getByRole('button', { name: "I'm done" }))

      // Then
      await screen.findByText('Your tutor is reviewing your answers')
      const main = screen.getByRole('main')
      const panels = [...main.querySelectorAll<HTMLElement>('[data-slot="practice-panel"]')]
      expect({
        finished: finished(),
        dialog: screen.queryByRole('alertdialog'),
        label: main.querySelector('[data-slot="lesson-label"]')?.textContent,
        footers: panels.map(
          (panel) => panel.querySelector('[data-slot="block-footer"]')?.textContent,
        ),
        controls: panels.flatMap((panel) =>
          [
            ...panel.querySelectorAll<HTMLButtonElement | HTMLTextAreaElement>(
              'button, textarea, input',
            ),
          ].map((control) =>
            control instanceof HTMLButtonElement ? control.disabled : control.readOnly,
          ),
        ),
        closing: closingText(await findClosing()),
      }).toEqual({
        finished: true,
        dialog: null,
        label: 'Lesson 1Finished',
        footers: [
          "Waiting for your tutor's feedback",
          "Waiting for your tutor's feedback",
          "Waiting for your tutor's feedback",
        ],
        controls: [true, true, true, true, true, true, true],
        closing: ['Your tutor is reviewing your answers', 'Feedback appears under each block.'],
      })
    })

    it('should save what the learner just typed before finishing', async () => {
      // Given
      const user = userEvent.setup()
      const { saved } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(F1, COPIES)))
      const panel = await findPanel(0)
      await user.type(answerOf(panel), 'abc')

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')
      await user.click(
        within(await screen.findByRole('alertdialog')).getByRole('button', { name: "I'm done" }),
      )

      // Then
      await screen.findByText('Your tutor is reviewing your answers')
      expect(saved()).toEqual([{ dojoId: RUST, number: 1, blockId: 'f1', text: 'abc' }])
    })
  })

  describe('given lesson 1 in progress with 2 blocks blank', () => {
    it('should say both go as unanswered', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(GOT, F1, COPIES)))
      await findClosing()

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      expect(dialogOf(await screen.findByRole('alertdialog')).text).toEqual(
        'Your answers freeze and your tutor reviews them. 2 blocks are blank; they go as unanswered.',
      )
    })
  })

  describe('given lesson 1 in progress with every block answered', () => {
    it('should ask without a word about blanks', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(lessonOf(GOT, { ...F1, answer: LEN })))
      await findClosing()

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      expect(dialogOf(await screen.findByRole('alertdialog')).text).toEqual(
        'Your answers freeze and your tutor reviews them.',
      )
    })
  })

  describe('given lesson 1 in progress with a practice panel', () => {
    it('should count the panel as blank until it records an answer', async () => {
      // When
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf({ ...F1, answer: LEN }, ORDER, STACK)),
      )

      // Then
      expect(closingText(await findClosing())).toEqual([
        'End of lesson 1',
        '1 of 2 answered. Finishing freezes your answers and sends them to your tutor.',
      ])
    })
  })

  describe('given lesson 1 finished', () => {
    it('should show the review, and ignore ⌘↵', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable({ ...ONE_BLANK, finished: true }))
      const closing = await findClosing()

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      await settle()
      expect({ dialog: screen.queryByRole('alertdialog'), closing: closingText(closing) }).toEqual({
        dialog: null,
        closing: ['Your tutor is reviewing your answers', 'Feedback appears under each block.'],
      })
    })
  })

  describe('given lesson 1 under review, with q2 left blank', () => {
    it("should show each verdict as its block's footer once the tutor gives feedback", async () => {
      // Given
      const { emit, setPublished, setPhase } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(UNDER_REVIEW),
      )
      await screen.findByText('Your tutor is reviewing your answers')

      // When
      setPublished([REVIEWED])
      setPhase('ready')
      emit({ _tag: 'FeedbackGiven', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      await screen.findByText('Feedback is in')
      expect(footers()).toEqual(['Correct. Bien.', 'Partial. Falta el lifetime.', NOT_ANSWERED])
    })
  })

  describe('given lesson 1 with feedback written in Markdown', () => {
    it("should render the comment's code and bold, keeping a generic as text", async () => {
      // When
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({
          ...REVIEWED,
          feedback: {
            ...REVIEWED.feedback,
            f1: { verdict: 'partial', comment: 'Watch `lo <= hi` and **return** a Vec<T>.' },
          },
        }),
      )

      // Then
      await screen.findByText('Feedback is in')
      const footer = screen
        .getAllByRole('region')
        .map((panel) => panel.querySelector('[data-slot="block-footer"]'))[1] as HTMLElement
      expect({
        text: footer.textContent,
        code: [...footer.querySelectorAll('code')].map((code) => code.textContent),
        bold: [...footer.querySelectorAll('strong')].map((strong) => strong.textContent),
      }).toEqual({
        text: 'Partial. Watch lo <= hi and return a Vec<T>.',
        code: ['lo <= hi'],
        bold: ['Partial.', 'return'],
      })
    })
  })

  describe('given lesson 1 with feedback on its answered blocks', () => {
    it('should sum it up with a chip per verdict and Next lesson', async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(REVIEWED))

      // Then
      await screen.findByText('Feedback is in')
      const closing = await findClosing()
      expect({
        closing: closingText(closing),
        chips: chipsOf(closing),
        next: nextLesson(closing).disabled,
      }).toEqual({
        closing: SUMMED_UP,
        chips: ['1 correct', '1 partial', '1 blank'],
        next: false,
      })
    })

    it("should scroll to a block with the chip's verdict when the learner clicks it", async () => {
      // Given
      const user = userEvent.setup()
      const scrolled: Array<Element> = []
      Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value(this: Element) {
          scrolled.push(this)
        },
      })
      renderAt(`/dojos/${RUST}/lessons/1/`, answerable(REVIEWED))
      await screen.findByText('Feedback is in')
      const closing = await findClosing()

      // When
      await user.click(within(closing).getByRole('button', { name: '1 partial' }))

      // Then
      expect(scrolled).toEqual([await findPanel(1)])
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView')
    })
  })

  describe("given lesson 1 with feedback on its answered blocks, on the learner's turn", () => {
    it('should open lesson 2 as being agreed when the learner presses Next lesson', async () => {
      // Given
      const user = userEvent.setup()
      const { location } = renderAt(`/dojos/${RUST}/lessons/1/`, answerable(REVIEWED))
      const closing = await findClosing()
      await waitFor(() => expect(nextLesson(closing).disabled).toEqual(false))

      // When
      await user.click(nextLesson(closing))

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      const item = within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('link')[1]
      expect({
        path: location(),
        page: readingOrder(),
        sidebar: item?.textContent,
      }).toEqual({
        path: `/dojos/${RUST}/lessons/2/`,
        page: ['Lesson 2', 'Being agreed', NOTE, 'Blocks', 'Written once you agree.'],
        sidebar: '2Being agreed',
      })
    })
  })

  describe('given lesson 1 answered, and a Claude Code removed since it opened', () => {
    it('should say so under the lesson when the learner finishes it, leaving it open', async () => {
      // Given
      const user = userEvent.setup()
      const { finished, setClaudeCode } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(ONE_BLANK),
      )
      await findClosing()
      setClaudeCode('missing')

      // When
      await confirmFinish(user)

      // Then
      await within(screen.getByRole('main')).findByText('Dojo needs Claude Code')
      expect({ finished: finished(), closing: closingText(await findClosing()) }).toEqual({
        finished: false,
        closing: [
          'End of lesson 1',
          '2 of 3 answered. Finishing freezes your answers and sends them to your tutor.',
        ],
      })
    })

    it('should ask to finish again once Check again finds it', async () => {
      // Given
      const user = userEvent.setup()
      const { finished, setClaudeCode } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(ONE_BLANK),
      )
      await findClosing()
      setClaudeCode('missing')
      await confirmFinish(user)
      const main = within(screen.getByRole('main'))
      const checkAgain = await main.findByRole('button', { name: 'Check again' })
      setClaudeCode('ready')

      // When
      await user.click(checkAgain)

      // Then
      await main.findByText("The lesson couldn't be finished. Try again.")
      expect({
        finished: finished(),
        notice: main.queryByText('Dojo needs Claude Code'),
      }).toEqual({ finished: false, notice: null })
    })
  })

  describe('given lesson 1 with feedback, and a Claude Code removed since it opened', () => {
    it('should say so under the lesson on Next lesson, staying on lesson 1', async () => {
      // Given
      const user = userEvent.setup()
      const { location, setClaudeCode } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(REVIEWED),
      )
      const closing = await findClosing()
      await waitFor(() => expect(nextLesson(closing).disabled).toEqual(false))
      setClaudeCode('missing')

      // When
      await user.click(nextLesson(closing))

      // Then
      await within(screen.getByRole('main')).findByText('Dojo needs Claude Code')
      expect(location()).toEqual(`/dojos/${RUST}/lessons/1/`)
    })
  })

  describe('given lesson 1 with feedback, its conversation in the live chat', () => {
    it("should fold that conversation into one row in the new session's chat on Next lesson", async () => {
      // Given
      const user = userEvent.setup()
      const { setLive } = renderAt(`/dojos/${RUST}/lessons/1/`, {
        ...answerable(REVIEWED),
        live: new Transcript({ ...LESSON_1_SESSION, items: LESSON_1_SESSION.items.slice(1) }),
        sessions: new Map([[S1, LESSON_1_SESSION]]),
      })
      const closing = await findClosing()
      await waitFor(() => expect(nextLesson(closing).disabled).toEqual(false))
      setLive(LIVE)

      // When
      await user.click(nextLesson(closing))

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      await waitFor(() => expect(threadOf(chatOf())).toEqual([FOLD_ROW, 'Te propongo borrowing.']))
    })
  })

  describe('given lesson 1 with feedback on only one of its answered blocks', () => {
    it('should show no footer on the answered block the tutor said nothing about', async () => {
      // When
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable({ ...REVIEWED, feedback: { w1: { verdict: 'incorrect', comment: 'No.' } } }),
      )

      // Then
      const closing = await findClosing()
      await screen.findByText('Feedback is in')
      expect({ footers: footers(), chips: chipsOf(closing) }).toEqual({
        footers: ['Incorrect. No.', undefined, NOT_ANSWERED],
        chips: ['1 incorrect', '1 blank'],
      })
    })
  })

  describe("given lesson 1 under review during the tutor's turn", () => {
    it('should keep Next lesson disabled until the tutor ends its turn', async () => {
      // Given
      const { emit, setPublished, setPhase } = renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(UNDER_REVIEW),
      )
      await screen.findByText('Your tutor is reviewing your answers')
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(2), turn: 'tutor' })
      setPublished([REVIEWED])
      setPhase('ready')
      emit({ _tag: 'FeedbackGiven', dojoId: RUST, number: LessonNumber.make(1) })
      await screen.findByText('Feedback is in')
      const closing = await findClosing()
      const working = {
        closing: closingText(closing),
        next: nextLesson(closing).disabled,
      }

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // Then
      await waitFor(() => expect(nextLesson(closing).disabled).toEqual(false))
      expect({ working, done: closingText(closing) }).toEqual({
        working: {
          closing: ['Feedback is in', 'Your tutor is updating your learning records'],
          next: true,
        },
        done: SUMMED_UP,
      })
    })
  })

  describe('given lesson 1 finished and summed up, with lesson 2 being agreed', () => {
    it('should read as finished, with its verdicts, summary and records', async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))

      // Then
      const closing = await findPastClosing()
      const main = screen.getByRole('main')
      expect({
        label: main.querySelector('[data-slot="lesson-label"]')?.textContent,
        footers: footers(),
        enabledControls: enabledAnswerControls(),
        closing: closingText(closing),
        summaryHeading: within(closing).queryByRole('heading', { name: "Your tutor's summary" })
          ?.textContent,
        chips: chipsOf(closing),
        records: within(closing).getByRole('link', { name: 'See them' }).getAttribute('href'),
      }).toEqual({
        label: 'Lesson 1Finished',
        footers: ['Correct. Bien.', 'Partial. Falta el lifetime.', NOT_ANSWERED],
        enabledControls: [],
        closing: [
          'Finished on 20 December',
          'Answers are frozen. Later warm-ups bring back what you missed.',
          SUMMARY,
          'Added 2 learning recordsSee them',
        ],
        summaryHeading: "Your tutor's summary",
        chips: ['1 correct', '1 partial', '1 blank'],
        records: `/dojos/${RUST}/records/?lesson=1`,
      })
    })

    it("should show lesson 1's conversation read-only in the chat, with a closed bar", async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))

      // Then
      const chat = await findChatHeaded('Lesson 1 conversation')
      expect({
        readOnly: within(chat).queryByText('Read-only') !== null,
        thread: threadOf(chat),
        composer: within(chat).queryByRole('textbox', { name: 'Message your tutor' }),
        bar: barOf(chat),
      }).toEqual({
        readOnly: true,
        thread: [
          '20 December',
          'Te propongo moves.',
          'Vale.',
          'Lesson 1 finished',
          'Feedback saved',
          SUMMARY,
        ],
        composer: null,
        bar: { text: CLOSED_ON_YOUR_TURN, back: 'Back to live chat' },
      })
    })

    it('should reopen lesson 2 with the live chat when the learner goes back to it', async () => {
      // Given
      const user = userEvent.setup()
      const { location } = renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))
      const chat = await findChatHeaded('Lesson 1 conversation')

      // When
      await user.click(within(chat).getByRole('button', { name: 'Back to live chat' }))

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      await within(chat).findByRole('textbox', { name: 'Message your tutor' })
      expect({
        path: location(),
        header: chatHeaderOf(chat),
        thread: threadOf(chat),
        bar: chat.querySelector('[data-slot="closed-conversation-bar"]'),
      }).toEqual({
        path: `/dojos/${RUST}/lessons/2/`,
        header: 'TutorPlanningYour turn',
        thread: [FOLD_ROW, 'Te propongo borrowing.'],
        bar: null,
      })
    })
  })

  describe("given lesson 1's session of 3 messages, with lesson 2 being agreed", () => {
    it("should start lesson 2's chat with lesson 1's conversation folded into one row", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/2/`, past(PAST))
      const chat = await findChatHeaded('Tutor')
      const fold = await within(chat).findByRole('button', { name: FOLD_ROW })

      // When
      await user.hover(fold)

      // Then
      expect({
        first: within(chat).getByRole('log', { name: 'Conversation' }).firstElementChild === fold,
        tooltip: (await tooltip()).textContent,
      }).toEqual({ first: true, tooltip: 'Open lesson 1 and its conversation' })
    })

    it('should open lesson 1 with its conversation read-only from the fold row', async () => {
      // Given
      const user = userEvent.setup()
      const { location } = renderAt(`/dojos/${RUST}/lessons/2/`, past(PAST))
      const chat = await findChatHeaded('Tutor')

      // When
      await user.click(await within(chat).findByRole('button', { name: FOLD_ROW }))

      // Then
      await findChatHeaded('Lesson 1 conversation')
      await waitFor(() => expect(threadOf(chat)).toContain(SUMMARY))
      expect({
        path: location(),
        readOnly: within(chat).queryByText('Read-only') !== null,
        composer: within(chat).queryByRole('textbox', { name: 'Message your tutor' }),
        thread: threadOf(chat),
      }).toEqual({
        path: `/dojos/${RUST}/lessons/1/`,
        readOnly: true,
        composer: null,
        thread: [
          '20 December',
          'Te propongo moves.',
          'Vale.',
          'Lesson 1 finished',
          'Feedback saved',
          SUMMARY,
        ],
      })
    })
  })

  describe('given lessons 1 and 2 finished, with lesson 3 being agreed', () => {
    it("should fold only lesson 2's session into lesson 3's chat", async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/3/`, {
        lessons: [
          PUBLISHED,
          { ...PUBLISHED, number: LessonNumber.make(2) },
          { number: LessonNumber.make(3), status: 'agreeing' },
        ],
        live: new Transcript({
          ...LIVE,
          previous: { sessionId: S2, lesson: LessonNumber.make(2) },
        }),
        sessions: new Map([
          [S1, LESSON_1_SESSION],
          [S2, LESSON_2_SESSION],
        ]),
      })

      // Then
      const chat = await findChatHeaded('Tutor')
      await within(chat).findByRole('button', { name: /messages$/ })
      expect(
        within(within(chat).getByRole('log', { name: 'Conversation' }))
          .getAllByRole('button')
          .map((button) => button.textContent),
      ).toEqual(['Lesson 2 conversation · 4 messages'])
    })
  })

  describe("given lesson 1 with feedback, and the new session's events arriving before its snapshot", () => {
    it("should start the new session's chat with the fold row and each new event once, without lesson 1's", async () => {
      // Given
      const user = userEvent.setup()
      const { setLive, holdLive, emit } = renderAt(`/dojos/${RUST}/lessons/1/`, {
        ...answerable(REVIEWED),
        live: new Transcript({ ...LESSON_1_SESSION, items: LESSON_1_SESSION.items.slice(1) }),
        sessions: new Map([[S1, LESSON_1_SESSION]]),
      })
      const closing = await findClosing()
      await waitFor(() => expect(nextLesson(closing).disabled).toEqual(false))
      setLive(LIVE)
      const snapshot = holdLive()

      // When
      await user.click(nextLesson(closing))
      await snapshot.reached
      await waitFor(() => expect(within(chatOf()).queryByRole('log')).toBeNull())
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(13), turn: 'tutor' })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(14), text: '¿Empezamos?' })
      emit({
        _tag: 'TutorTextDelta',
        dojoId: RUST,
        seq: Seq.make(12),
        text: 'Te propongo borrowing.',
      })
      snapshot.release()

      // Then
      await waitFor(() =>
        expect(threadOf(chatOf())).toEqual([FOLD_ROW, 'Te propongo borrowing.', '¿Empezamos?']),
      )
    })
  })

  describe("given lesson 2's chat stopped on an auth failure, with lesson 1 finished", () => {
    it("should keep the composer open after a reconnect, through lesson 1's conversation and back", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/2/`, {
        ...past(PAST),
        live: AUTH_FAILED,
        claudeCodeLogin: true,
      })
      const chat = await findChatHeaded('Tutor')
      await user.click(await within(chat).findByRole('button', { name: 'Reconnect' }))
      const panel = await screen.findByRole('region', { name: 'Reconnect Claude' })
      await user.click(within(panel).getByRole('button', { name: 'Check again' }))
      await within(chat).findByText('Reconnected with your Claude Code login')

      // When
      await user.click(await within(chat).findByRole('button', { name: FOLD_ROW }))
      await findChatHeaded('Lesson 1 conversation')
      await user.click(within(chat).getByRole('button', { name: 'Back to live chat' }))

      // Then
      const composer = await within(chat).findByRole('textbox', { name: 'Message your tutor' })
      expect({
        editable: composer.getAttribute('contenteditable'),
        reconnect: within(chat).queryByRole('button', { name: 'Reconnect' }) !== null,
        reconnected: within(chat).queryByText('Reconnected with your Claude Code login') !== null,
      }).toEqual({ editable: 'true', reconnect: false, reconnected: true })
    })
  })

  describe("given lesson 2's chat longer than the column, with lesson 1 finished", () => {
    it('should open each session at its end, wherever the learner had scrolled to', async () => {
      // Given
      layOutThreads()
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/2/`, { ...past(PAST), live: LONG_LIVE })
      const chat = await findChatHeaded('Tutor')
      const fold = await within(chat).findByRole('button', { name: FOLD_ROW })
      scrollTo(threadScroll(chat), 0)

      // When
      await user.click(fold)
      await findChatHeaded('Lesson 1 conversation')
      await waitFor(() => expect(threadOf(chat)).toContain(SUMMARY))
      const closed = hiddenBelow(threadScroll(chat))
      scrollTo(threadScroll(chat), 0)
      await user.click(within(chat).getByRole('button', { name: 'Back to live chat' }))
      await within(chat).findByRole('textbox', { name: 'Message your tutor' })

      // Then
      expect({ closed, live: hiddenBelow(threadScroll(chat)) }).toEqual({ closed: 0, live: 0 })
    })
  })

  describe("given the Dojo's first session", () => {
    it('should start the chat with its first message', async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, {
        ...answerable(LESSON),
        live: new Transcript({ ...LESSON_1_SESSION, items: LESSON_1_SESSION.items.slice(1) }),
      })

      // Then
      const chat = await findChatHeaded('Tutor')
      const log = within(chat).getByRole('log', { name: 'Conversation' })
      expect({
        first: log.firstElementChild?.textContent,
        rows: within(log).queryAllByRole('button'),
      }).toEqual({ first: 'Te propongo moves.', rows: [] })
    })
  })

  describe('given lesson 1 finished, with lesson 2 live and its tutor working', () => {
    it('should say in the closed bar that the tutor is working', async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, {
        ...past(PAST),
        live: new Transcript({ ...LIVE, turn: 'tutor' }),
      })

      // Then
      const chat = await findChatHeaded('Lesson 1 conversation')
      await waitFor(() =>
        expect(barOf(chat).text).toEqual(
          "This conversation is closed. Lesson 2's chat is live, tutor is working.",
        ),
      )
    })
  })

  describe('given lesson 1 finished and summed up in Markdown', () => {
    it("should render the summary's Markdown, not its marks", async () => {
      // When
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        past({
          ...PAST,
          summary: 'Hoy has entendido **los moves**.\n\n- `String` se mueve\n- `i32` se copia',
        }),
      )

      // Then
      const closing = await findPastClosing()
      expect({
        closing: closingText(closing),
        strong: [...closing.querySelectorAll('strong')].map((node) => node.textContent),
        items: [...closing.querySelectorAll('li')].map((node) => node.textContent),
        code: [...closing.querySelectorAll('li code')].map((node) => node.textContent),
      }).toEqual({
        closing: [
          'Finished on 20 December',
          'Answers are frozen. Later warm-ups bring back what you missed.',
          'Hoy has entendido los moves.',
          'Added 2 learning recordsSee them',
        ],
        strong: ['los moves'],
        items: ['String se mueve', 'i32 se copia'],
        code: ['String', 'i32'],
      })
    })
  })

  describe('given lesson 1 finished with no summary from the tutor', () => {
    it('should leave the summary out of the closing section', async () => {
      // When
      renderAt(`/dojos/${RUST}/lessons/1/`, past({ ...PAST, summary: null }))

      // Then
      const closing = await findPastClosing()
      expect({
        closing: closingText(closing),
        summaryHeading: within(closing).queryByText("Your tutor's summary"),
      }).toEqual({
        closing: [
          'Finished on 20 December',
          'Answers are frozen. Later warm-ups bring back what you missed.',
          'Added 2 learning recordsSee them',
        ],
        summaryHeading: null,
      })
    })
  })

  describe('given lesson 1 being written', () => {
    it('should ignore ⌘↵', async () => {
      // Given
      const user = userEvent.setup()
      const { emit } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      emit(draftOf([DRAFT_PROSE, DRAFT_QUIZ]))
      await screen.findByText(WRITING)

      // When
      await user.keyboard('{Meta>}{Enter}{/Meta}')

      // Then
      await settle()
      expect({
        dialog: screen.queryByRole('alertdialog'),
        closing: document.querySelector('[data-slot="closing-section"]'),
      }).toEqual({ dialog: null, closing: null })
    })
  })

  describe('given lesson 1 being agreed', () => {
    it('should show the Dojo studying once the tutor publishes it', async () => {
      // Given
      const { emit, setLessons, setPublished, setPhase } = renderAt(`/dojos/${RUST}/lessons/1/`, {
        lessons: [OWNERSHIP],
      })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })

      // When
      setLessons([PUBLISHED])
      setPublished([LESSON])
      setPhase('studying')
      emit({
        _tag: 'ToolActivityChanged',
        dojoId: RUST,
        seq: Seq.make(2),
        id: 'toolu_1',
        label: 'Published lesson 1, Ownership and borrowing',
        status: 'done',
      })
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Ownership and borrowing' }),
      ).toBeDefined()
      expect({
        header: chatHeaderOf(await findChatHeaded('Studying')),
        sidebar: within(screen.getByRole('list', { name: 'Lessons' }))
          .getAllByRole('link')
          .map((link) => link.textContent),
        chat: within(screen.getByRole('log', { name: 'Conversation' })).getByText(
          'Published lesson 1, Ownership and borrowing',
        ).textContent,
      }).toEqual({
        header: 'TutorStudyingYour turn',
        sidebar: ['1Ownership and borrowing'],
        chat: 'Published lesson 1, Ownership and borrowing',
      })
    })
  })

  describe('given lesson 1 agreed, which the tutor writes', () => {
    it('should show the closed blocks read-only, with the tutor still writing', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(2), turn: 'tutor' })

      // When
      emit(draftOf([DRAFT_PROSE, DRAFT_QUIZ]))

      // Then
      const heading = await screen.findByRole('heading', {
        level: 1,
        name: 'Ownership and borrowing',
      })
      const main = screen.getByRole('main')
      const item = within(screen.getByRole('list', { name: 'Lessons' })).getByRole('link')
      expect({
        heading: heading.textContent,
        prose: within(main).getByText('Each value has one owner.').textContent,
        writing: within(main).getByText(WRITING).textContent,
        enabled: [...main.querySelectorAll('button, input, textarea, select')].filter(
          (control) => !(control as HTMLButtonElement).disabled,
        ).length,
        sidebar: item.textContent,
      }).toEqual({
        heading: 'Ownership and borrowing',
        prose: 'Each value has one owner.',
        writing: WRITING,
        enabled: 0,
        sidebar: '1Ownership and borrowing',
      })
    })

    it("should say it is the learner's turn once the tutor ends its turn unpublished", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(2), turn: 'tutor' })
      emit(draftOf([DRAFT_PROSE, DRAFT_QUIZ]))
      await screen.findByText(WRITING)

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // Then
      const item = within(screen.getByRole('list', { name: 'Lessons' })).getByRole('link')
      await waitFor(() =>
        expect({
          sidebar: item.textContent,
          header: chatHeaderOf(chatOf()),
        }).toEqual({ sidebar: '1Ownership and borrowing', header: 'TutorPlanningYour turn' }),
      )
    })

    it('should go back to being agreed when the learner stops the tutor mid-write', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      emit(draftOf([DRAFT_PROSE]))
      await screen.findByText(WRITING)

      // When
      emit({ _tag: 'DraftDropped', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      expect({
        heading: (await screen.findByRole('heading', { level: 1, name: 'Being agreed' }))
          .textContent,
        writing: screen.queryByText(WRITING),
      }).toEqual({ heading: 'Being agreed', writing: null })
    })

    it('should show the published lesson once the tutor publishes it', async () => {
      // Given
      const { emit, setLessons, setPublished } = renderAt(`/dojos/${RUST}/lessons/1/`, {
        lessons: [OWNERSHIP],
      })
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })
      emit(draftOf([DRAFT_PROSE]))
      emit(draftOf([DRAFT_PROSE, DRAFT_QUIZ]))
      await screen.findByText(WRITING)

      // When
      setLessons([PUBLISHED])
      setPublished([LESSON])
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      expect(await screen.findByText(LESSON.objective)).toBeDefined()
      expect({
        heading: screen.getByRole('heading', { level: 1 }).textContent,
        writing: screen.queryByText(WRITING),
      }).toEqual({ heading: 'Ownership and borrowing', writing: null })
    })
  })

  describe('given lesson 1 proposed', () => {
    it('should show it as being agreed, with the blocks still to write', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [OWNERSHIP] })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })

      // Then
      expect(readingOrder()).toEqual([
        'Lesson 1',
        'Being agreed',
        NOTE,
        'Proposed',
        'Ownership',
        'Predict moves',
        '15 min',
        'Blocks',
        'Written once you agree.',
      ])
    })
  })

  describe('given lesson 2 proposed with a warm-up', () => {
    it('should say what the warm-up covers', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/2/`, {
        lessons: [
          {
            ...OWNERSHIP,
            number: LessonNumber.make(2),
            title: 'Borrowing',
            objective: 'Lend without moving',
            duration: 20,
            warmup: 'Moves, the question you missed.',
          },
        ],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })

      // Then
      expect(readingOrder()).toEqual([
        'Lesson 2',
        'Being agreed',
        NOTE,
        'Proposed',
        'Borrowing',
        'Lend without moving',
        '20 min',
        'Warm-up: Moves, the question you missed.',
        'Blocks',
        'Written once you agree.',
      ])
    })
  })

  describe('given no proposal for the lesson yet', () => {
    it("should say it isn't proposed, with the blocks still to write", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [] })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Not proposed yet' })

      // Then
      expect(readingOrder()).toEqual([
        'Lesson 1',
        'Not proposed yet',
        'Your tutor proposes each lesson in the chat.',
        'Blocks',
        'Written once you agree.',
      ])
    })

    it('should show the proposal once the tutor makes it', async () => {
      // Given
      const { emit, setLessons } = renderAt(`/dojos/${RUST}/lessons/1/`, { lessons: [] })
      await screen.findByRole('heading', { level: 1, name: 'Not proposed yet' })

      // When
      setLessons([OWNERSHIP])
      emit({ _tag: 'LessonProposed', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      expect(await screen.findByRole('heading', { level: 1, name: 'Being agreed' })).toBeDefined()
    })
  })

  describe('given lesson 4 open, with text selected in it', () => {
    it('should offer to ask about it, with ⌘L', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()

      // When
      select(SHARED)

      // Then
      const ask = await askButton()
      expect({
        name: nameOf(ask),
        keys: ask.querySelector('[data-slot="kbd"]')?.textContent,
      }).toEqual({ name: 'Ask about this', keys: '⌘L' })
    })

    it('should insert it as a token where the cursor is, the cursor after it', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      await user.keyboard('¿Por qué ?{ArrowLeft}')
      select(FIRST)

      // When
      await user.click(await askButton())
      await user.keyboard(' falla')

      // Then
      expect(composerContent()).toEqual([`¿Por qué [${FIRST}] falla?`])
    })

    it('should show the start of a long passage on its token', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()

      // When
      select(`Por eso push pide &mut self: ${SHARED}`)
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await waitFor(() => expect(composerContent()).toEqual(['[Por eso push pide &mut self:…]']))
    })

    it("should name the passage's lesson and quiz, and show it whole, on hovering its token", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(FIRST)
      await user.keyboard('{Meta>}l{/Meta}')

      // When
      await user.hover(await composerToken(0))

      // Then
      expect((await tooltip()).textContent).toEqual(`Lesson 4, quiz 01: ${FIRST}`)
    })

    it("should name the passage's lesson as text, on hovering a token from its prose", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(SHARED)
      await user.keyboard('{Meta>}l{/Meta}')

      // When
      await user.hover(await composerToken(0))

      // Then
      expect((await tooltip()).textContent).toEqual(`Lesson 4, text: ${SHARED}`)
    })

    it('should keep offering to ask about it while the chat scrolls', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      const chat = await findChatHeaded('Tutor')
      select(SHARED)
      await askButton()

      // When
      fireEvent.scroll(threadScroll(chat))

      // Then
      expect(nameOf(await askButton())).toEqual('Ask about this')
    })

    it('should tint the passage in the lesson while its token waits in the composer', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(SHARED)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await composerToken(0)
      expect(tinted()).toEqual([SHARED])
    })
  })

  describe('given lesson 4 open, with a paragraph of its prose triple-clicked', () => {
    it('should ask about that whole paragraph', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      tripleClick(SHARED)

      // When
      await user.click(await askButton())
      await user.hover(await composerToken(0))

      // Then
      expect((await tooltip()).textContent).toEqual(
        'Lesson 4, text: Por eso push pide &mut self: mientras exista una referencia compartida a un elemento, el compilador no te deja modificar el vector.',
      )
    })
  })

  describe('given lesson 4 open, with a selection from its quiz into the chat', () => {
    it('should ask about only the part in the quiz', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      selectIntoChat('No')

      // When
      await user.click(await askButton())
      await user.hover(await composerToken(0))

      // Then
      expect((await tooltip()).textContent).toEqual('Lesson 4, quiz 01: No')
    })
  })

  describe('given lesson 4 open, offering to ask about a selection that has since moved into the chat', () => {
    it('should stop offering it', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      select(SHARED)
      await askButton()

      // When
      moveSelectionToChat()
      fireEvent(document, new Event('selectionchange'))

      // Then
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: /^Ask about this/ })).toBeNull(),
      )
    })

    it('should ignore a click on the offer, inserting nothing', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(SHARED)
      const ask = await askButton()
      moveSelectionToChat()

      // When
      fireEvent.click(ask)

      // Then
      await settle()
      expect({ composer: composerContent(), tinted: tinted() }).toEqual({
        composer: [''],
        tinted: [],
      })
    })
  })

  describe('given lesson 4 open, with prose over a formula selected in it', () => {
    it('should send the formula once, as the tutor wrote it', async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/4/`, voltage())
      await findLesson4()
      await focusedComposer()
      selectAcross('voltaje ', ' sube')

      // When
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: 'voltaje $V(t)$ sube',
              source: { _tag: 'LessonBlock', lesson: 4, blockId: 'prose', label: 'text' },
            },
          ],
        },
      ])
    })

    it('should take the whole formula when the selection ends inside it', async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/4/`, voltage())
      await findLesson4()
      await focusedComposer()
      selectAcross('voltaje ', 'V')

      // When
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: 'voltaje $V(t)$',
              source: { _tag: 'LessonBlock', lesson: 4, blockId: 'prose', label: 'text' },
            },
          ],
        },
      ])
    })
  })

  describe('given lesson 4 open, with lines of its code selected', () => {
    it('should send them with their line breaks and indentation', async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/4/`, {
        lessons: [BORROWS_SUMMARY],
        published: [
          {
            ...BORROWS,
            blocks: [
              {
                _tag: 'Code',
                language: 'python',
                code: 'def total(xs):\n    s = 0\n    for x in xs:\n        s += x\n    return s',
              },
            ],
          },
        ],
      })
      await findLesson4()
      await focusedComposer()
      await highlightedCode()
      select('def total(xs):\n    s = 0\n    for x in xs:\n        s += x')

      // When
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: 'def total(xs):\n    s = 0\n    for x in xs:\n        s += x',
              source: { _tag: 'LessonBlock', lesson: 4, blockId: 'prose', label: 'text' },
            },
          ],
        },
      ])
    })
  })

  describe('given lesson 4 open, with a selection from its prose over its quiz', () => {
    it("should send each block on its own line, without the quiz's number and head", async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      selectAcross('el vector', 'v.push(4)')

      // When
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect(sent()).toEqual([
        {
          dojoId: RUST,
          message: [
            {
              _tag: 'Passage',
              text: 'el vector.\n¿Compila let primero = &v[0]; antes de v.push(4)',
              source: { _tag: 'LessonBlock', lesson: 4, blockId: 'prose', label: 'text' },
            },
          ],
        },
      ])
    })
  })

  describe('given lesson 4 open, with a passage in the composer', () => {
    it('should add another token on the next ⌘L, after the first', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(SHARED)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      select(FIRST)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await waitFor(() =>
        expect(composerContent()).toEqual([`[${SHARED.slice(0, 28)}…][${FIRST}]`]),
      )
    })

    it('should remove the token on ⌫ right after it, and nothing else', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      await user.keyboard('Mira ')
      select(FIRST)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)

      // When
      await user.keyboard('{Backspace}')

      // Then
      expect(composerContent()).toEqual(['Mira '])
    })

    it('should keep the tint of a passage inside it once its own token goes', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      select(`Por eso push pide &mut self: ${SHARED}`)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      select(SHARED)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(1)

      // When
      await user.keyboard('{ArrowLeft}{Backspace}')

      // Then
      await waitFor(() => expect(composerContent()).toEqual([`[${SHARED.slice(0, 28)}…]`]))
      expect(tinted()).toEqual([SHARED])
    })

    it('should send the message with its passage in place, and untint it', async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      await user.keyboard('¿Por qué ')
      select(FIRST)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)

      // When
      await user.keyboard(' falla?{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect({ sent: sent(), tinted: tinted() }).toEqual({
        sent: [
          {
            dojoId: RUST,
            message: [
              { _tag: 'Text', text: '¿Por qué ' },
              {
                _tag: 'Passage',
                text: FIRST,
                source: { _tag: 'LessonBlock', lesson: 4, blockId: 'w1', label: 'quiz 01' },
              },
              { _tag: 'Text', text: ' falla?' },
            ],
          },
        ],
        tinted: [],
      })
    })

    it('should keep the token in the sent message, with the same tooltip', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      await focusedComposer()
      await user.keyboard('¿Por qué ')
      select(FIRST)
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)
      await user.keyboard(' falla?{Enter}')

      // When
      const bubble = await findLearnerBubble()
      await user.hover(within(bubble).getByText(FIRST))

      // Then
      expect({
        bubble: contentOf(bubble),
        tooltip: (await tooltip()).textContent,
      }).toEqual({
        bubble: `¿Por qué [${FIRST}] falla?`,
        tooltip: `Lesson 4, quiz 01: ${FIRST}`,
      })
    })
  })

  describe('given lesson 1 open, with a passage from the prose before a quiz to the prose after it in the composer', () => {
    it("should count down the quiz's tries on a wrong pick", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(
        `/dojos/${RUST}/lessons/1/`,
        answerable(lessonOf(MOVES, { _tag: 'Prose', markdown: 'Then the compiler checks it.' })),
      )
      const quiz = await findQuiz(0)
      await focusedComposer()
      selectAcross('Each value', 'checks it')
      await user.keyboard('{Meta>}l{/Meta}')
      await composerToken(0)

      // When
      await user.click(within(quiz).getByRole('button', { name: /Copies it/ }))

      // Then
      await waitFor(() => expect(quizState(quiz).head).toEqual('Quiz1 try left'))
    })
  })

  describe('given finished lesson 1 open, its conversation read-only in the chat, with text selected in it', () => {
    it('should switch the chat to the live session with the token in its composer, keeping lesson 1 in the centre', async () => {
      // Given
      const user = userEvent.setup()
      const { location } = renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))
      const chat = await findChatHeaded('Lesson 1 conversation')
      select(OWNER)

      // When
      await user.click(await askButton())

      // Then
      await composerToken(0)
      expect({
        path: location(),
        centre: screen.getByRole('heading', { level: 1 }).textContent,
        header: chatHeaderOf(chat),
        thread: threadOf(chat),
        composer: composerContent(),
      }).toEqual({
        path: `/dojos/${RUST}/lessons/1/`,
        centre: 'Ownership and borrowing',
        header: 'TutorPlanningYour turn',
        thread: [FOLD_ROW, 'Te propongo borrowing.'],
        composer: [`[${OWNER}]`],
      })
    })

    it("should name lesson 1 on the token, and send the passage as lesson 1's", async () => {
      // Given
      const user = userEvent.setup()
      const { sent } = renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))
      await findChatHeaded('Lesson 1 conversation')
      select(OWNER)
      await user.click(await askButton())
      await user.hover(await composerToken(0))
      const named = (await tooltip()).textContent

      // When
      await user.keyboard('{Enter}')

      // Then
      await waitFor(() => expect(sent()).toHaveLength(1))
      expect({ named, sent: sent() }).toEqual({
        named: `Lesson 1, text: ${OWNER}`,
        sent: [
          {
            dojoId: RUST,
            message: [
              {
                _tag: 'Passage',
                text: OWNER,
                source: { _tag: 'LessonBlock', lesson: 1, blockId: 'prose', label: 'text' },
              },
            ],
          },
        ],
      })
    })

    it("should show lesson 1's conversation again once the learner leaves it and comes back", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/1/`, past(PAST))
      await findChatHeaded('Lesson 1 conversation')
      select(OWNER)
      await user.click(await askButton())
      await composerToken(0)
      const lessons = screen.getByRole('list', { name: 'Lessons' })
      await user.click(within(lessons).getByRole('link', { name: /Being agreed/ }))
      await screen.findByRole('heading', { level: 1, name: 'Being agreed' })

      // When
      await user.click(within(lessons).getByRole('link', { name: /Ownership and borrowing/ }))

      // Then
      const chat = await findChatHeaded('Lesson 1 conversation')
      expect(barOf(chat)).toEqual({ text: CLOSED_ON_YOUR_TURN, back: 'Back to live chat' })
    })
  })

  describe('given lesson 4 open, with nothing selected', () => {
    it('should focus the composer on ⌘L, inserting nothing', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      const heading = await findLesson4()
      const composer = await focusedComposer()
      await user.click(heading)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await waitFor(() => expect(document.activeElement).toBe(composer))
      expect(composerContent()).toEqual([''])
    })
  })

  describe('given lesson 4 open, with the chat hidden', () => {
    it('should show the chat and focus the composer on ⌘L with nothing selected', async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      const heading = await findLesson4()
      const composer = await focusedComposer()
      await user.click(within(chatOf()).getByRole('button', { name: 'Hide chat' }))
      await user.click(heading)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await waitFor(() => expect(document.activeElement).toBe(composer))
      expect({
        hidden: chatAside().getAttribute('aria-hidden'),
        composer: composerContent(),
      }).toEqual({ hidden: 'false', composer: [''] })
    })

    it("should show the chat with the passage's token in the composer on ⌘L", async () => {
      // Given
      const user = userEvent.setup()
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      const composer = await focusedComposer()
      await user.click(within(chatOf()).getByRole('button', { name: 'Hide chat' }))
      select(FIRST)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await composerToken(0)
      expect({
        hidden: chatAside().getAttribute('aria-hidden'),
        focused: document.activeElement === composer,
        composer: composerContent(),
      }).toEqual({ hidden: 'false', focused: true, composer: [`[${FIRST}]`] })
    })
  })

  describe('given lesson 4 open, with Settings open', () => {
    it('should close Settings and focus the composer on ⌘L with nothing selected', async () => {
      // Given
      const user = userEvent.setup()
      const { emitApp } = renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      const heading = await findLesson4()
      const composer = await focusedComposer()
      emitApp({ _tag: 'SettingsToggleRequested' })
      await screen.findByRole('region', { name: 'Claude' })
      await user.click(heading)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await waitFor(() => expect(document.activeElement).toBe(composer))
      expect({
        settings: screen.queryByRole('region', { name: 'Claude' }),
        composer: composerContent(),
      }).toEqual({ settings: null, composer: [''] })
    })

    it("should close Settings with the passage's token in the composer on ⌘L", async () => {
      // Given
      const user = userEvent.setup()
      const { emitApp } = renderAt(`/dojos/${RUST}/lessons/4/`, borrows())
      await findLesson4()
      const composer = await focusedComposer()
      emitApp({ _tag: 'SettingsToggleRequested' })
      await screen.findByRole('region', { name: 'Claude' })
      select(FIRST)

      // When
      await user.keyboard('{Meta>}l{/Meta}')

      // Then
      await composerToken(0)
      expect({
        settings: screen.queryByRole('region', { name: 'Claude' }),
        focused: document.activeElement === composer,
        composer: composerContent(),
      }).toEqual({ settings: null, focused: true, composer: [`[${FIRST}]`] })
    })
  })

  describe('given lesson 4 open, with no message in the live chat', () => {
    it('should hint at asking about a selection', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/4/`, borrows())

      // When
      await findLesson4()

      // Then
      const hint = await waitFor(() => {
        const found = chatOf().querySelector<HTMLElement>('[data-slot="empty-chat-hint"]')
        expect(found).not.toBeNull()
        return found as HTMLElement
      })
      expect(hint.textContent).toEqual(HINT)
    })
  })

  describe("given lesson 2 being agreed, with only the tutor's message in the live chat", () => {
    it('should hint at asking about a selection', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/2/`, past(PAST))

      // When
      const chat = await findChatHeaded('Tutor')

      // Then
      expect(chat.querySelector('[data-slot="empty-chat-hint"]')?.textContent).toEqual(HINT)
    })
  })

  describe("given lesson 2 being agreed, with the learner's message sent in the live chat", () => {
    it('should leave the hint out', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/2/`, { ...past(PAST), live: LONG_LIVE })

      // When
      const chat = await findChatHeaded('Tutor')

      // Then
      expect(chat.querySelector('[data-slot="empty-chat-hint"]')).toBeNull()
    })
  })

  describe("given lesson 2 being agreed, with the learner's message queued in the live chat", () => {
    it('should leave the hint out', async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/2/`, { ...past(PAST), live: QUEUED_LIVE })

      // When
      const chat = await findChatHeaded('Tutor')

      // Then
      expect(chat.querySelector('[data-slot="empty-chat-hint"]')).toBeNull()
    })
  })

  describe("given a lesson number that isn't one", () => {
    it("should say the lesson doesn't exist", async () => {
      // Given
      renderAt(`/dojos/${RUST}/lessons/abc/`, { lessons: [OWNERSHIP] })

      // When
      const missing = await screen.findByText("This lesson doesn't exist.")

      // Then
      expect(missing).toBeDefined()
    })
  })
})

function borrows() {
  return { lessons: [BORROWS_SUMMARY], published: [BORROWS] }
}

function voltage() {
  return {
    lessons: [BORROWS_SUMMARY],
    published: [
      {
        ...BORROWS,
        blocks: [{ _tag: 'Prose', markdown: 'El voltaje $V(t)$ sube con el tiempo.' }],
      },
    ],
  } satisfies Parameters<typeof renderAt>[1]
}

function findLesson4() {
  return screen.findByRole('heading', { level: 1, name: 'Préstamos mutables y Vec' })
}

// Shiki loads a language on first use and then replaces the plain code, which would drop a
// selection made in it before; a learner selects the code they see highlighted.
function highlightedCode() {
  return waitFor(
    () => expect(screen.getByRole('main').querySelector('article .shiki')).not.toBeNull(),
    // Loading Shiki and a grammar is the slowest step here when suites run side by side.
    { timeout: 4000 },
  )
}

// Selects `text` in the lesson as a drag would, across the elements it spans, and lets go.
function select(text: string) {
  const article = screen.getByRole('main').querySelector('article') as HTMLElement
  const nodes: Array<Text> = []
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  const whole = nodes.map((node) => node.data).join('')
  const start = whole.indexOf(text)
  if (start === -1) throw new Error(`The lesson doesn't say "${text}"`)
  const range = document.createRange()
  let offset = 0
  for (const node of nodes) {
    const end = offset + node.data.length
    if (start >= offset && start < end) range.setStart(node, start - offset)
    if (start + text.length > offset && start + text.length <= end)
      range.setEnd(node, start + text.length - offset)
    offset = end
  }
  const selection = document.getSelection() as Selection
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent.mouseUp(range.startContainer.parentElement as HTMLElement)
}

// Selects from `from` in the lesson's text to the end of `to`, the first rendered text that says
// it after `from`, as a drag over a formula would, and lets go.
function selectAcross(from: string, to: string) {
  const article = screen.getByRole('main').querySelector('article') as HTMLElement
  const nodes: Array<Text> = []
  const walker = document.createTreeWalker(article, NodeFilter.SHOW_TEXT, (node) =>
    node.parentElement?.closest('.katex-mathml')
      ? NodeFilter.FILTER_REJECT
      : NodeFilter.FILTER_ACCEPT,
  )
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  const start = nodes.findIndex((node) => node.data.includes(from))
  const end = nodes.findIndex((node, index) => index > start && node.data.includes(to))
  if (start === -1 || end === -1) throw new Error(`The lesson doesn't say "${from}…${to}"`)
  const startNode = nodes[start] as Text
  const endNode = nodes[end] as Text
  const range = document.createRange()
  range.setStart(startNode, startNode.data.indexOf(from))
  range.setEnd(endNode, endNode.data.indexOf(to) + to.length)
  const selection = document.getSelection() as Selection
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent.mouseUp(startNode.parentElement as HTMLElement)
}

// Presses three times on the text node saying `text` in the lesson, as a triple-click does; happy-dom
// selects nothing on its own.
function tripleClick(text: string) {
  const article = screen.getByRole('main').querySelector('article') as HTMLElement
  const node = textNodesOf(article).find((candidate) => candidate.data.includes(text))
  if (node === undefined) throw new Error(`The lesson doesn't say "${text}"`)
  const target = node.parentElement as HTMLElement
  for (const detail of [1, 2, 3]) {
    fireEvent.mouseDown(target, { detail })
    fireEvent.mouseUp(target, { detail })
    fireEvent.click(target, { detail })
  }
}

// Selects from the lesson's text node saying exactly `from` to the end of the chat's first text, as
// a drag past the lesson would, and lets go.
function selectIntoChat(from: string) {
  const article = screen.getByRole('main').querySelector('article') as HTMLElement
  const start = textNodesOf(article).find((node) => node.data === from)
  const end = textNodesOf(chatOf()).find((node) => node.data.trim() !== '')
  if (start === undefined || end === undefined) throw new Error(`The lesson doesn't say "${from}"`)
  if (!(start.compareDocumentPosition(end) & Node.DOCUMENT_POSITION_FOLLOWING))
    throw new Error('The chat comes before the lesson')
  const range = document.createRange()
  range.setStart(start, 0)
  range.setEnd(end, end.data.length)
  const selection = document.getSelection() as Selection
  selection.removeAllRanges()
  selection.addRange(range)
  fireEvent.mouseUp(start.parentElement as HTMLElement)
}

// Selects the chat's first text in one step, as a triple-click running out of the lesson does,
// without letting go in the lesson.
function moveSelectionToChat() {
  const node = textNodesOf(chatOf()).find((candidate) => candidate.data.trim() !== '')
  if (node === undefined) throw new Error('The chat shows no text')
  ;(document.getSelection() as Selection).setBaseAndExtent(node, 0, node, node.data.length)
}

function textNodesOf(root: HTMLElement): Array<Text> {
  const nodes: Array<Text> = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  return nodes
}

function askButton() {
  return screen.findByRole('button', { name: /^Ask about this/ })
}

// The composer takes focus on its own, and typing before then would land outside its text.
async function focusedComposer() {
  const composer = await screen.findByRole('textbox', { name: 'Message your tutor' })
  await waitFor(() => expect(document.activeElement).toBe(composer))
  return composer
}

// Each line of the composer, its tokens in brackets.
function composerContent() {
  return [...screen.getByRole('textbox', { name: 'Message your tutor' }).querySelectorAll('p')].map(
    contentOf,
  )
}

function composerToken(index: number) {
  return waitFor(() => {
    const tokens = screen
      .getByRole('textbox', { name: 'Message your tutor' })
      .querySelectorAll<HTMLElement>('[data-slot="passage-token"]')
    expect(tokens.length).toBeGreaterThan(index)
    return tokens[index] as HTMLElement
  })
}

// An element's text, each token's in brackets.
function contentOf(element: Element): string {
  if (element.matches('[data-slot="passage-token"]')) return `[${element.textContent}]`
  return [...element.childNodes]
    .map((node) => (node instanceof Element ? contentOf(node) : (node.textContent ?? '')))
    .join('')
}

// The text each tint paints. One whose text the page replaced paints nothing: a browser collapses
// it, and happy-dom, which keeps no range live, leaves it on the removed nodes.
function tinted() {
  return [...(CSS.highlights.get('passage-pending') ?? [])]
    .filter((range) => range.startContainer.isConnected && range.endContainer.isConnected)
    .map(String)
    .filter((text) => text !== '')
}

function findLearnerBubble() {
  return waitFor(() => {
    const bubble = within(chatOf())
      .getByRole('log', { name: 'Conversation' })
      .querySelector<HTMLElement>('[data-slot="learner-message"]')
    expect(bubble).not.toBeNull()
    return bubble as HTMLElement
  })
}

function answerable(lesson: Lesson) {
  return {
    lessons: [PUBLISHED],
    published: [lesson],
    quizKeys: new Map([
      ['w1', MOVES_KEY],
      ['w2', COPIES_KEY],
    ]),
    solutions: new Map([['f1', LEN_SOLUTION]]),
  }
}

function past(lesson: Lesson) {
  return {
    ...answerable(lesson),
    lessons: [PUBLISHED, AGREEING],
    live: LIVE,
    sessions: new Map([[S1, LESSON_1_SESSION]]),
  }
}

function findPastClosing() {
  return waitFor(() => {
    const closing = document.querySelector<HTMLElement>('[data-slot="closing-section"]')
    expect(closing?.querySelector('h2')?.textContent).toEqual('Finished on 20 December')
    return closing as HTMLElement
  })
}

// Every quiz option, field and button inside the lesson's practice panels the learner could use.
function enabledAnswerControls() {
  return [
    ...screen
      .getByRole('main')
      .querySelectorAll<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement>(
        '[data-slot="practice-panel"] :is(button, input, textarea)',
      ),
  ]
    .filter((control) => !control.disabled && !('readOnly' in control && control.readOnly))
    .map((control) => control.textContent || control.getAttribute('aria-label'))
}

function chatOf() {
  return screen.getByRole('complementary', { name: 'Chat' })
}

// Found while hidden too, which takes it out of the accessibility tree.
function chatAside() {
  return screen.getByRole('complementary', { name: 'Chat', hidden: true })
}

function chatHeaderOf(chat: HTMLElement) {
  return chat.querySelector('[data-slot="chat-header"]')?.textContent
}

// Once its header names it and its thread has loaded.
function findChatHeaded(text: string) {
  return waitFor(() => {
    const chat = chatOf()
    expect(chatHeaderOf(chat)).toContain(text)
    within(chat).getByRole('log', { name: 'Conversation' })
    return chat
  })
}

function threadOf(chat: HTMLElement) {
  return [...within(chat).getByRole('log', { name: 'Conversation' }).children].map(
    (item) => item.textContent,
  )
}

function barOf(chat: HTMLElement) {
  const bar = chat.querySelector<HTMLElement>('[data-slot="closed-conversation-bar"]')
  return {
    text: bar?.querySelector('p')?.textContent,
    back: bar === null ? undefined : within(bar).getByRole('button').textContent,
  }
}

// happy-dom lays nothing out, so each thread shows 300px, and each item takes 100px plus 1px per
// character.
function layOutThreads() {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return Array.from(this.querySelectorAll("[role='log'] > *")).reduce(
      (height, item) => height + 100 + (item.textContent?.length ?? 0),
      0,
    )
  })
}

function threadScroll(chat: HTMLElement) {
  const scroll = within(chat)
    .getByRole('log', { name: 'Conversation' })
    .closest<HTMLElement>("[data-slot='thread-scroll']")
  if (scroll === null) throw new Error('The conversation is not in a scrolling thread')
  return scroll
}

// How much of the thread lies below what it shows; a browser clamps an overshoot to 0.
function hiddenBelow(scroll: HTMLElement) {
  return Math.max(0, scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop)
}

function scrollTo(scroll: HTMLElement, top: number) {
  scroll.scrollTop = top
  fireEvent.scroll(scroll)
}

async function findQuiz(index: number) {
  await screen.findByRole('heading', { level: 1, name: 'Ownership and borrowing' })
  const quizzes = screen
    .getAllByRole('region')
    .filter((panel) => panel.getAttribute('data-slot') === 'practice-panel')
  return quizzes[index] as HTMLElement
}

function quizState(quiz: HTMLElement) {
  return {
    head: quiz.querySelector('[data-slot="practice-panel-head"]')?.textContent,
    options: within(quiz)
      .getAllByRole('button')
      .map((option) => ({
        text: option.textContent,
        state: option.getAttribute('data-state'),
        mark: within(option).queryByRole('img')?.getAttribute('aria-label') ?? null,
        disabled: (option as HTMLButtonElement).disabled,
      })),
    why: [...quiz.querySelectorAll('[data-slot="quiz-why"]')].map((why) => why.textContent),
  }
}

async function findPanel(index: number) {
  await screen.findByRole('heading', { level: 1, name: 'Ownership and borrowing' })
  const panels = screen
    .getAllByRole('region')
    .filter((panel) => panel.getAttribute('data-slot') === 'practice-panel')
  return panels[index] as HTMLElement
}

function answerOf(panel: HTMLElement) {
  return within(panel).getByRole('textbox', { name: 'Your answer' }) as
    | HTMLInputElement
    | HTMLTextAreaElement
}

function freeformState(panel: HTMLElement) {
  const answer = answerOf(panel)
  const reveal = within(panel).getByRole('button', { name: 'Show solution' }) as HTMLButtonElement
  return {
    head: panel.querySelector('[data-slot="practice-panel-head"]')?.textContent,
    answer: answer.value,
    readOnly: answer.readOnly,
    reveal: reveal.disabled ? 'disabled' : 'enabled',
    hint: panel.querySelector('[data-slot="freeform-hint"]')?.textContent,
    solution: panel.querySelector('[data-slot="freeform-solution"]')?.textContent ?? null,
  }
}

function findClosing() {
  return waitFor(() => {
    const closing = document.querySelector<HTMLElement>('[data-slot="closing-section"]')
    expect(closing).not.toBeNull()
    return closing as HTMLElement
  })
}

function closingText(closing: HTMLElement) {
  return [...closing.querySelectorAll('h2, p')].map((node) => node.textContent)
}

function footers() {
  return [...screen.getByRole('main').querySelectorAll('[data-slot="practice-panel"]')].map(
    (panel) => panel.querySelector('[data-slot="block-footer"]')?.textContent,
  )
}

function chipsOf(closing: HTMLElement) {
  return [...closing.querySelectorAll('[data-slot="verdict-chip"]')].map((chip) => chip.textContent)
}

async function confirmFinish(user: ReturnType<typeof userEvent.setup>) {
  await user.keyboard('{Meta>}{Enter}{/Meta}')
  const dialog = await screen.findByRole('alertdialog')
  await user.click(within(dialog).getByRole('button', { name: "I'm done" }))
}

function nextLesson(closing: HTMLElement) {
  return within(closing).getByRole('button', { name: 'Next lesson' }) as HTMLButtonElement
}

function dialogOf(dialog: HTMLElement) {
  return {
    title: within(dialog).getByRole('heading').textContent,
    text: dialog.querySelector('p')?.textContent,
    buttons: within(dialog).getAllByRole('button').map(nameOf),
  }
}

// The keys a button shows are hidden hints, so a button's name is its text without them.
function nameOf(button: HTMLElement) {
  return [...button.childNodes]
    .filter((node) => !(node instanceof HTMLElement && node.getAttribute('aria-hidden') === 'true'))
    .map((node) => node.textContent)
    .join('')
}

// Base UI gives a tooltip no role, so it is found by the slot its content carries.
function tooltip() {
  return waitFor(() => {
    const content = document.querySelector<HTMLElement>('[data-slot="tooltip-content"]')
    expect(content).not.toBeNull()
    return content as HTMLElement
  })
}

// Lets a pick that shouldn't happen have its chance to reach the fake.
// The switcher is the sidebar's button named after the open Dojo.
async function switcher() {
  return within(await screen.findByRole('navigation')).findByRole('button', {
    name: /^Rust para firmware\b/,
  })
}

function settle() {
  return act(() => new Promise((resolve) => setTimeout(resolve, 50)))
}

function readingOrder() {
  const main = screen.getByRole('main')
  return [...main.querySelectorAll('h1, h2, h3, p, li')].map((node) => node.textContent)
}

function codeOf(block: HTMLElement) {
  return {
    text: block.querySelector('pre')?.textContent,
    copy: within(block).getByRole('button', { name: 'Copy code' }).getAttribute('aria-label'),
  }
}

// happy-dom loads no frame, so each iframe's window is a fake the test posts from and reads what
// the page sent it.
function fakeBlockFrames() {
  const windows = new WeakMap<HTMLIFrameElement, FakeFrameWindow>()
  const windowOf = (frame: HTMLElement): FakeFrameWindow => {
    const iframe = frame as HTMLIFrameElement
    const existing = windows.get(iframe)
    if (existing !== undefined) return existing
    const received: Array<unknown> = []
    const created = { received, postMessage: (message: unknown) => received.push(message) }
    windows.set(iframe, created)
    return created
  }
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockImplementation(function (
    this: HTMLIFrameElement,
  ) {
    return windowOf(this) as unknown as Window
  })
  const post = (source: FakeFrameWindow, data: unknown) =>
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', { data, source: source as unknown as Window }),
      )
    })
  return {
    load: (frame: HTMLElement) => act(() => fireEvent.load(frame)),
    post: (frame: HTMLElement, data: unknown) => post(windowOf(frame), data),
    postFromElsewhere: (data: unknown) => post({ received: [], postMessage: () => 0 }, data),
    received: (frame: HTMLElement) => windowOf(frame).received,
  }
}

// happy-dom has no user activation, so the test says whether the learner's input is recent.
function fakeUserActivation(isActive: boolean) {
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    get: () => ({ isActive, hasBeenActive: isActive }),
  })
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, 'userActivation')
  })
}

type FakeFrameWindow = {
  readonly received: Array<unknown>
  readonly postMessage: (message: unknown) => unknown
}

// A custom answer block's head, from its frame: what it says, and whether a check or a lock marks
// its status.
function customHead(frame: HTMLElement) {
  const head = frame
    .closest('[data-slot="practice-panel"]')
    ?.querySelector('[data-slot="practice-panel-head"]')
  const icons = [...(head?.querySelectorAll('svg') ?? [])]
  return {
    text: head?.textContent,
    check: icons.some((icon) => icon.classList.contains('lucide-circle-check')),
    lock: icons.some((icon) => icon.classList.contains('lucide-lock')),
  }
}

function skeletonOf(block: HTMLElement) {
  return block.querySelector<HTMLElement>('[data-slot="block-skeleton"]')?.style.height ?? null
}

const ENTER_SHORTCUT = {
  dojo: 'shortcut',
  key: 'Enter',
  code: 'Enter',
  altKey: false,
  shiftKey: false,
  repeat: false,
}

const STEPS_ERROR = 'ReferenceError: STEPS is not defined'

// Lesson 1 with a quiz, an answer block second among the panels, and a figure, each custom block
// at `version`.
function customBlocks(version = '10aa84dd') {
  return {
    lessons: [PUBLISHED],
    published: [
      {
        ...LESSON,
        blocks: [
          LESSON.blocks[1] as LessonBlock,
          { _tag: 'Custom', id: 'order', answer: true, value: null, state: null, version },
          { _tag: 'Custom', id: 'fig', answer: false, value: null, state: null, version },
        ],
      },
    ],
  } satisfies Parameters<typeof renderAt>[1]
}

// The notice a block that didn't load shows in place of its frame, or null while it hasn't failed.
function brokenOf(block: HTMLElement) {
  const notice = block.querySelector<HTMLElement>('[data-slot="broken-block"]')
  if (notice === null) return null
  return {
    title: notice.querySelector('[data-slot="broken-block-title"]')?.textContent,
    note: notice.querySelector('p')?.textContent,
    error: notice.querySelector('pre')?.textContent,
    buttons: [...notice.querySelectorAll('button')].map((button) => button.textContent),
    frame: block.querySelector('iframe'),
  }
}

// Each button in `block` by its accessible name.
function buttonsOf(block: HTMLElement) {
  return [...block.querySelectorAll('button')].map(
    (button) => button.getAttribute('aria-label') ?? button.textContent,
  )
}

// The system appearance is a boundary the test drives, so matchMedia answers from a switch.
function fakeColorScheme(scheme: 'light' | 'dark') {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  let dark = scheme === 'dark'
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (media: string) =>
      ({
        media,
        get matches() {
          return media === '(prefers-color-scheme: dark)' && dark
        },
        onchange: null,
        addEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
          listeners.add(listener),
        removeEventListener: (_: string, listener: (event: MediaQueryListEvent) => void) =>
          listeners.delete(listener),
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => true,
      }) as unknown as MediaQueryList,
  )
  return {
    change(next: 'light' | 'dark') {
      dark = next === 'dark'
      for (const listener of listeners)
        listener({ matches: dark, media: '' } as MediaQueryListEvent)
    },
  }
}

function renderAt(
  path: string,
  main: {
    lessons: ReadonlyArray<LessonSummary>
    published?: ReadonlyArray<Lesson>
    quizKeys?: ReadonlyMap<string, QuizReveal>
    solutions?: ReadonlyMap<string, string>
    live?: Transcript
    sessions?: ReadonlyMap<SessionId, Transcript>
    claudeCodeLogin?: boolean
  },
) {
  // While held, main reads the live transcript only once released.
  let hold: { reached: () => void; released: Promise<void> } | null = null
  const holdLive = () => {
    const reached = Promise.withResolvers<void>()
    const released = Promise.withResolvers<void>()
    hold = { reached: reached.resolve, released: released.promise }
    return {
      reached: reached.promise,
      release: () => {
        hold = null
        released.resolve()
      },
    }
  }
  const heldSessions = Layer.effect(
    SessionRepository,
    Effect.gen(function* () {
      const sessions = yield* SessionRepository
      return SessionRepository.of({
        ...sessions,
        transcript: (dojoId, sessionId) =>
          Effect.suspend(() => {
            const current = sessionId === undefined ? hold : null
            if (current === null) return sessions.transcript(dojoId, sessionId)
            current.reached()
            return Effect.andThen(
              Effect.promise(() => current.released),
              sessions.transcript(dojoId, sessionId),
            )
          }),
      })
    }),
  ).pipe(Layer.provideMerge(InMemorySessionRepository.layer))
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      heldSessions,
      InMemoryServerEventRepository.layer,
      InMemoryFilesRepository.layer,
      InMemoryLessonRepository.layer,
      InMemoryExternalLinkRepository.layer,
    ),
  )
  const setLessons = (lessons: ReadonlyArray<LessonSummary>) =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
        Ref.set(store.lessons, new Map([[RUST, lessons]])),
      ),
    )
  const setPublished = (lessons: ReadonlyArray<Lesson>) =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
        Ref.set(store.published, new Map([[RUST, lessons]])),
      ),
    )
  const setLive = (transcript: Transcript) =>
    runtime.runSync(
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Ref.set(store.transcripts, new Map([[RUST, transcript]])),
      ),
    )
  const setPhase = (phase: Dojo['phase']) =>
    runtime.runSync(
      InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
        Ref.update(store.dojos, (dojos) => dojos.map((dojo) => new Dojo({ ...dojo, phase }))),
      ),
    )
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Effect.all([
          Ref.set(store.connection, new Connection({ inUse: 'claude-code', hasApiKey: false })),
          Ref.set(store.claudeCodeLogin, main.claudeCodeLogin ?? false),
        ]),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
        Ref.set(store.dojos, [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ]),
      ),
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Effect.all([
          Ref.set(
            store.transcripts,
            new Map([
              [
                RUST,
                main.live ??
                  new Transcript({ seq: Seq.make(1), turn: 'learner', items: [], queued: [] }),
              ],
            ]),
          ),
          Ref.set(store.sessions, new Map([[RUST, main.sessions ?? new Map()]])),
        ]),
      ),
    ]),
  )
  setLessons(main.lessons)
  setPublished(main.published ?? [])
  runtime.runSync(
    InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
      Ref.set(store.quizKeys, new Map([[RUST, main.quizKeys ?? new Map()]])),
    ),
  )
  runtime.runSync(
    InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
      Ref.set(store.solutions, new Map([[RUST, main.solutions ?? new Map()]])),
    ),
  )
  const finished = () =>
    runtime
      .runSync(
        InMemoryLessonRepository.InMemoryLessonStore.use((store) => Ref.get(store.published)),
      )
      .get(RUST)?.[0]?.finished
  const setUnreadable = (unreadable: boolean) =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
        Ref.set(store.unreadable, unreadable),
      ),
    )
  const setClaudeCode = (status: ClaudeCode['status']) =>
    runtime.runSync(
      Effect.all([
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.set(
            store.claudeCode,
            new ClaudeCode({
              status,
              installed: status === 'missing' ? null : '2.1.100',
              required: '2.1.100',
            }),
          ),
        ),
        InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
          Ref.set(store.claudeCodeUnavailable, status !== 'ready'),
        ),
      ]),
    )
  const saved = () =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) => Ref.get(store.saved)),
    )
  const savedAnswers = () =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) => Ref.get(store.savedAnswers)),
    )
  const savedStates = () =>
    runtime.runSync(
      InMemoryLessonRepository.InMemoryLessonStore.use((store) => Ref.get(store.savedStates)),
    )
  const picks = () =>
    Object.fromEntries(
      (
        runtime
          .runSync(
            InMemoryLessonRepository.InMemoryLessonStore.use((store) => Ref.get(store.published)),
          )
          .get(RUST)?.[0]?.blocks ?? []
      ).flatMap((block) => (block._tag === 'Quiz' ? [[block.id, block.picks]] : [])),
    )
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: 'always',
    context: { runtime, queryClient: createQueryClient() },
  })
  render(<RouterProvider router={router} />)
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore)
  return {
    location: () => router.state.location.pathname,
    go: (to: string) => act(() => router.history.push(to)),
    opened: () =>
      runtime.runSync(
        InMemoryExternalLinkRepository.InMemoryExternalLinkStore.use((store) =>
          Ref.get(store.opened),
        ),
      ),
    sent: () =>
      runtime.runSync(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.sent)),
      ),
    setLessons,
    setPublished,
    setPhase,
    setLive,
    holdLive,
    picks,
    saved,
    setUnreadable,
    // Main finds this Claude Code the next time it looks.
    setClaudeCode,
    savedAnswers,
    savedStates,
    finished,
    emit: (event: Api.DojoEventDto) => act(() => events.emit('dojo', event)),
    emitApp: (event: Api.SettingsToggleRequestedDto) => act(() => events.emit('app', event)),
  }
}
