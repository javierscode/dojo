import type * as Api from '@dojo/api-schema'
import {
  DojoId,
  LessonNumber,
  ModelId,
  QueuedMessageId,
  ReferenceSlug,
  Seq,
} from '@dojo/api-schema'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as ManagedRuntime from 'effect/ManagedRuntime'
import * as Ref from 'effect/Ref'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createQueryClient } from '@/application/contexts/app/query-client.context'
import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { Connection } from '@/domain/entities/connection.entity'
import { Dojo } from '@/domain/entities/dojo.entity'
import type { LearningRecord } from '@/domain/entities/learning-record.entity'
import type { LessonSummary, OutlinedLessonSummary } from '@/domain/entities/lesson-summary.entity'
import type { Mission, ValidMission } from '@/domain/entities/mission.entity'
import { Model } from '@/domain/entities/model.entity'
import type { Reference } from '@/domain/entities/reference.entity'
import type { Resources } from '@/domain/entities/resources.entity'
import { Transcript } from '@/domain/entities/transcript.entity'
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
  vi.unstubAllGlobals()
})

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')

const SONNET = new Model({
  id: ModelId.make('sonnet'),
  name: 'Sonnet 5.5',
  description: 'Balanced',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
})

const HAIKU = new Model({
  id: ModelId.make('haiku'),
  name: 'Haiku 5.5',
  description: 'Fastest',
  efforts: [],
})

const ASKED = new Transcript({
  seq: Seq.make(4),
  turn: 'learner',
  items: [{ kind: 'message', role: 'tutor', text: 'Hola, ¿para qué?' }],
  queued: [],
})

describe('InterviewPage', () => {
  describe('given a Dojo whose tutor is working', () => {
    it('should show the interview in the centre, with no chat column', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'tutor' }),
        ],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })

      // When
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // Then
      expect({
        chat: screen.queryByRole('complementary') !== null,
        placeholder: screen.queryByText('Answer your tutor…') !== null,
        switcher: switcherTexts('R', 'Rust para firmware'),
        status: pageState().status,
      }).toEqual({
        chat: false,
        placeholder: true,
        switcher: ['R', 'Rust para firmware'],
        status: 'Tutor is working',
      })
    })
  })

  describe('given a Dojo waiting for the learner', () => {
    it("should say it is the learner's turn", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'pan de masa madre', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })

      // When
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // Then
      expect(pageState().status).toEqual('Your turn')
    })
  })

  describe("given the tutor's first reply streams in", () => {
    it("should show the reply as it is written, then the learner's turn", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'tutor' }),
        ],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // When
      emit({ _tag: 'SessionStarted', dojoId: RUST, seq: Seq.make(1) })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(2), text: 'Hola' })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(3), text: ', ¿para qué?' })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(4), turn: 'learner' })

      // Then
      await screen.findByText('Hola, ¿para qué?')
      expect(pageState()).toEqual({
        thread: ['Hola, ¿para qué?'],
        status: 'Your turn',
      })
    })
  })

  describe('given a tutor reply written in Markdown', () => {
    it('should render its emphasis and its list, not the marks', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'Effect', phase: 'planning', turn: 'learner' })],
        transcripts: [
          [
            RUST,
            new Transcript({
              seq: Seq.make(1),
              turn: 'learner',
              items: [
                {
                  kind: 'message',
                  role: 'tutor',
                  text: 'Two questions:\n\n1. **Why Effect?** A project?\n2. **Your level?** `pipe`?',
                },
              ],
              queued: [],
            }),
          ],
        ],
      })

      // When
      const thread = await screen.findByRole('log', { name: 'Conversation' })
      await within(thread).findByText('Why Effect?')

      // Then
      expect({
        strong: [...thread.querySelectorAll('strong')].map((node) => node.textContent),
        items: within(thread)
          .getAllByRole('listitem')
          .map((node) => node.textContent),
        code: [...thread.querySelectorAll('code')].map((node) => node.textContent),
      }).toEqual({
        strong: ['Why Effect?', 'Your level?'],
        items: ['Why Effect? A project?', 'Your level? pipe?'],
        code: ['pipe'],
      })
    })
  })

  describe("given the tutor starts a new turn with no learner's message since its last", () => {
    it("should write the new turn's reply as a message of its own", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'ready', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(5), turn: 'tutor' })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(6), text: 'Toca el reloj.' })

      // Then
      await waitFor(() => expect(threadTexts()).toHaveLength(2))
      expect(threadTexts()).toEqual(['Hola, ¿para qué?', 'Toca el reloj.'])
    })
  })

  describe('given the transcript already holds events up to seq 4', () => {
    it('should ignore a pushed event it already holds', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(3), text: ', ¿para qué?' })
      await act(nextFrame)

      // Then
      expect(threadTexts()).toEqual(['Hola, ¿para qué?'])
    })

    it('should append a newer delta to the last tutor message', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'tutor' }),
        ],
        transcripts: [[RUST, new Transcript({ ...ASKED, turn: 'tutor', tutorWriting: true })]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(5), text: ' ¿Más?' })

      // Then
      await screen.findByText('Hola, ¿para qué? ¿Más?')
      expect(threadTexts()).toEqual(['Hola, ¿para qué? ¿Más?'])
    })

    it("should ignore an event that is not one of the Dojo's", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: '5', text: ' ¿Más?' })
      emit({
        _tag: 'TutorTextDelta',
        dojoId: '9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d',
        seq: 5,
        text: ' ¿Más?',
      })
      await act(nextFrame)

      // Then
      expect(threadTexts()).toEqual(['Hola, ¿para qué?'])
    })
  })

  describe('given the Dojo list reloads with an older turn after a pushed turn change', () => {
    it("should keep the learner's turn and let them send", async () => {
      // Given
      const { emit, user, reloadDojos } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'tutor' }),
        ],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await focusedComposer()
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(1), turn: 'learner' })
      await waitFor(() => expect(pageState().status).toEqual('Your turn'))

      // When
      await reloadDojos([
        new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'tutor' }),
      ])
      await user.keyboard('Para un ESP32')

      // Then
      expect({
        ...pageState(),
        send: screen.getByRole('button', { name: 'Send' }).hasAttribute('disabled'),
      }).toEqual({
        thread: [],
        status: 'Your turn',
        send: false,
      })
    })
  })

  describe('given the tutor uses a tool', () => {
    it('should show its line with a spinner while it runs', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'pan', phase: 'planning', turn: 'tutor' })],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // When
      emit(searched(1, 'running'))

      // Then
      await screen.findByText(SEARCHED)
      expect(activityLines()).toEqual([{ text: SEARCHED, spinning: true }])
    })

    it('should keep the line, static, once the tool is done', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'pan', phase: 'planning', turn: 'tutor' })],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      emit(searched(1, 'running'))
      await screen.findByText(SEARCHED)

      // When
      emit(searched(2, 'done'))

      // Then
      await waitFor(() => expect(activityLines()).toEqual([{ text: SEARCHED, spinning: false }]))
    })

    it("should keep a failed tool's line, static and muted", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'pan', phase: 'planning', turn: 'tutor' })],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      emit(searched(1, 'running'))
      await screen.findByText(SEARCHED)

      // When
      emit(searched(2, 'failed'))

      // Then
      await waitFor(() =>
        expect(activityLines()).toEqual([{ text: SEARCHED, spinning: false, muted: true }]),
      )
    })

    it('should start a new tutor message for text written after the line', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'pan', phase: 'planning', turn: 'tutor' })],
        transcripts: [
          [RUST, new Transcript({ seq: Seq.make(0), turn: 'tutor', items: [], queued: [] })],
        ],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // When
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(1), text: 'Busco guías.' })
      emit(searched(2, 'running'))
      emit(searched(3, 'done'))
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(4), text: 'Encontré cinco.' })

      // Then
      await screen.findByText('Encontré cinco.')
      expect({ thread: threadTexts(), lines: activityLines() }).toEqual({
        thread: ['Busco guías.', 'Encontré cinco.'],
        lines: [{ text: SEARCHED, spinning: false }],
      })
    })
  })

  describe("given a transcript that kept the tutor's activity", () => {
    it('should read the line back as static', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ id: RUST, name: 'pan', phase: 'planning', turn: 'learner' })],
        transcripts: [
          [
            RUST,
            new Transcript({
              seq: Seq.make(6),
              turn: 'learner',
              items: [
                { kind: 'activity', id: 't1', label: 'Resources saved', status: 'done' },
                { kind: 'message', role: 'tutor', text: 'He reunido cinco recursos.' },
              ],
              queued: [],
            }),
          ],
        ],
      })

      // When
      await screen.findByText('He reunido cinco recursos.')

      // Then
      expect(activityLines()).toEqual([{ text: 'Resources saved', spinning: false }])
    })
  })

  describe("given the learner's turn", () => {
    it('should send on ↵, with ⇧↵ breaking the line, and empty the composer', async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      const composer = await focusedComposer()

      // When
      await user.keyboard('a{Shift>}{Enter}{/Shift}b{Enter}')

      // Then
      await waitFor(async () => expect((await sent()).length).toEqual(1))
      expect({ sent: await sent(), composer: composer.textContent }).toEqual({
        sent: [{ dojoId: RUST, message: [{ _tag: 'Text', text: 'a\nb' }] }],
        composer: '',
      })
    })

    it('should break the line on ⌥↵ instead of sending', async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      const composer = await focusedComposer()

      // When
      await user.keyboard('a{Alt>}{Enter}{/Alt}b{Enter}')

      // Then
      await waitFor(async () => expect((await sent()).length).toEqual(1))
      expect({ sent: await sent(), composer: composer.textContent }).toEqual({
        sent: [{ dojoId: RUST, message: [{ _tag: 'Text', text: 'a\nb' }] }],
        composer: '',
      })
    })

    it('should show the tutor working once the message is sent', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
      })
      await focusedComposer()

      // When
      await user.keyboard('Para un ESP32')
      await user.click(screen.getByRole('button', { name: 'Send' }))

      // Then
      await screen.findByText('Para un ESP32')
      await waitFor(() => expect(pageState().status).toEqual('Tutor is working'))
      expect({
        ...pageState(),
        stop: screen.queryByRole('button', { name: 'Stop' }) !== null,
      }).toEqual({
        thread: ['Hola, ¿para qué?', 'Para un ESP32'],
        status: 'Tutor is working',
        stop: true,
      })
    })
  })

  describe('given a Dojo on Sonnet 5.5 at High', () => {
    it('should name both on the chip, with its tooltip', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      const chip = await screen.findByRole('button', { name: 'Sonnet 5.5 High' })

      // When
      await user.hover(chip)

      // Then
      expect((await tooltip()).textContent).toEqual('Change model and effort')
    })

    it('should open the menu with the models and the effort row', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))

      // When
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))

      // Then
      const menu = await screen.findByRole('dialog', { name: 'Claude' })
      expect(menuState(menu)).toEqual({
        models: [
          { name: 'Sonnet 5.5', description: 'Balanced', checked: true },
          { name: 'Haiku 5.5', description: 'Fastest', checked: false },
        ],
        efforts: [
          { name: 'Low', checked: false },
          { name: 'Med', checked: false },
          { name: 'High', checked: true },
          { name: 'X-High', checked: false },
          { name: 'Max', checked: false },
        ],
        note: 'Careful lessons and feedback',
        reset: 'Reset to default',
        working: false,
        footer: 'More providers later',
      })
    })

    it('should scroll the chosen model into view when the menu opens', async () => {
      // Given
      const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
      const { user } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))

      // When
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))

      // Then
      const menu = await screen.findByRole('dialog', { name: 'Claude' })
      expect(scrolled.mock.contexts).toEqual([
        within(menu).getByRole('radio', { name: /Sonnet 5\.5/ }),
      ])
      scrolled.mockRestore()
    })

    it('should name each level and what it is for in its tooltip', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))
      const menu = await screen.findByRole('dialog', { name: 'Claude' })

      // When
      await user.hover(within(menu).getByRole('radio', { name: 'X-High' }))

      // Then
      expect((await tooltip()).textContent).toEqual('Extra high: Harder topics, slower')
    })

    it('should send a picked level and keep the menu open, until Esc closes it', async () => {
      // Given
      const { user, choices } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))
      const menu = await screen.findByRole('dialog', { name: 'Claude' })

      // When
      await user.click(within(menu).getByRole('radio', { name: 'X-High' }))

      // Then
      await within(menu).findByText('Harder topics, slower')
      const open = menuState(screen.getByRole('dialog', { name: 'Claude' }))
      await user.keyboard('{Escape}')
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
      expect({
        choices: choices(),
        checked: open.efforts.find((effort) => effort.checked)?.name,
        chip: screen.getByRole('button', { name: 'Sonnet 5.5 Extra high' }) !== null,
      }).toEqual({
        choices: [{ dojoId: RUST, model: 'sonnet', effort: 'xhigh' }],
        checked: 'X-High',
        chip: true,
      })
    })

    it('should go back to Default on Reset to default', async () => {
      // Given
      const { user, choices } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))
      const menu = await screen.findByRole('dialog', { name: 'Claude' })

      // When
      await user.click(within(menu).getByRole('button', { name: 'Reset to default' }))

      // Then
      await screen.findByRole('button', { name: 'Sonnet 5.5' })
      expect({
        choices: choices(),
        menu: menuState(screen.getByRole('dialog', { name: 'Claude' })),
      }).toEqual({
        choices: [{ dojoId: RUST, model: 'sonnet', effort: null }],
        menu: expect.objectContaining({
          efforts: expect.not.arrayContaining([expect.objectContaining({ checked: true })]),
          note: 'The model decides',
          reset: 'Default, the model decides',
        }),
      })
    })

    it('should hide the effort row once a model without effort is picked', async () => {
      // Given
      const { user, choices } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))
      const menu = await screen.findByRole('dialog', { name: 'Claude' })

      // When
      await user.click(within(menu).getByRole('radio', { name: /Haiku 5\.5/ }))

      // Then
      await screen.findByRole('button', { name: 'Haiku 5.5' })
      expect({
        choices: choices(),
        menu: menuState(screen.getByRole('dialog', { name: 'Claude' })),
      }).toEqual({
        choices: [{ dojoId: RUST, model: 'haiku', effort: null }],
        menu: {
          models: [
            { name: 'Sonnet 5.5', description: 'Balanced', checked: false },
            { name: 'Haiku 5.5', description: 'Fastest', checked: true },
          ],
          efforts: [],
          note: null,
          reset: null,
          working: false,
          footer: 'More providers later',
        },
      })
    })
  })

  describe("given a Dojo on Sonnet at High whose models Claude couldn't list", () => {
    it('should name the stored model in a chip that opens no menu', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, { ...onSonnetHigh('learner'), models: [] })
      const model = await screen.findByText('sonnet')

      // When
      await user.click(model)

      // Then
      expect({
        chip: model.parentElement?.textContent,
        buttons: screen.queryAllByRole('button', { name: /sonnet/i }),
        menu: screen.queryByRole('dialog'),
      }).toEqual({ chip: 'sonnetHigh', buttons: [], menu: null })
    })
  })

  describe('given a first list of models that fails', () => {
    it('should list them again and show the chip', async () => {
      // Given
      const main = { ...onSonnetHigh('learner'), failedModelLists: 1 }

      // When
      renderAt(`/dojos/${RUST}/`, main)

      // Then
      expect(await screen.findByRole('button', { name: 'Sonnet 5.5 High' })).not.toBeNull()
    })
  })

  describe('given Claude offers a new model while the page is open', () => {
    afterEach(() => vi.useRealTimers())

    it('should list it when the learner comes back to Dojo later', async () => {
      // Given
      const { setModels } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await screen.findByRole('button', { name: 'Sonnet 5.5 High' })
      setModels([new Model({ ...SONNET, name: 'Sonnet 5.6' }), HAIKU])
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 10 * 60_000 })

      // When
      fireEvent(window, new Event('visibilitychange'))

      // Then
      expect(await screen.findByRole('button', { name: 'Sonnet 5.6 High' })).not.toBeNull()
    })

    it('should list it once the tutor goes on in a new session', async () => {
      // Given
      const { emit, setModels } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('learner'))
      await screen.findByRole('button', { name: 'Sonnet 5.5 High' })
      setModels([new Model({ ...SONNET, name: 'Sonnet 5.6' }), HAIKU])

      // When
      emit({ _tag: 'SessionStarted', dojoId: RUST, seq: Seq.make(5) })

      // Then
      expect(await screen.findByRole('button', { name: 'Sonnet 5.6 High' })).not.toBeNull()
    })
  })

  describe('given the tutor works while the menu is open', () => {
    it("should say a change applies from the tutor's next turn", async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, onSonnetHigh('tutor'))

      // When
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5 High' }))

      // Then
      const menu = await screen.findByRole('dialog', { name: 'Claude' })
      expect(menuState(menu).working).toEqual(true)
    })
  })
  describe('given the tutor is working', () => {
    it('should queue a message sent meanwhile, with a delete button', async () => {
      // Given
      const { user, sent } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await focusedComposer()

      // When
      await user.keyboard('a{Enter}')

      // Then
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))
      await user.hover(screen.getByRole('button', { name: 'Delete' }))
      expect({
        sent: await sent(),
        thread: threadTexts(),
        queued: queuedMessages(),
        tooltip: (await screen.findByText('Delete', { selector: '[data-slot=tooltip-content]' }))
          .textContent,
      }).toEqual({
        sent: [{ dojoId: RUST, message: [{ _tag: 'Text', text: 'a' }] }],
        thread: ['Busco guías.'],
        queued: [{ text: 'a', status: 'Queued', deletable: true }],
        tooltip: 'Delete',
      })
    })

    it('should turn the send button into Stop, naming ⌘. in its tooltip', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await focusedComposer()

      // When
      await user.hover(screen.getByRole('button', { name: 'Stop' }))

      // Then
      const kbd = await screen.findByText('⌘.', { selector: 'kbd' })
      expect({
        send: screen.queryByRole('button', { name: 'Send' }) !== null,
        tooltip: kbd.parentElement?.textContent,
      }).toEqual({ send: false, tooltip: 'Stop⌘.' })
    })

    it('should stop the turn on ⌘.', async () => {
      // Given
      const { user, stops } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await focusedComposer()

      // When
      await user.keyboard('{Meta>}.{/Meta}')

      // Then
      await waitFor(async () => expect(await stops()).toEqual([RUST]))
    })

    it('should stop the turn on ⌘. typed with ⇧, as AZERTY types the period', async () => {
      // Given
      const { stops } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      const composer = await focusedComposer()

      // When
      fireEvent.keyDown(composer, { key: '.', code: 'Comma', metaKey: true, shiftKey: true })

      // Then
      await waitFor(async () => expect(await stops()).toEqual([RUST]))
    })

    it('should stop the turn from the Stop button', async () => {
      // Given
      const { user, stops } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await focusedComposer()

      // When
      await user.click(screen.getByRole('button', { name: 'Stop' }))

      // Then
      await waitFor(async () => expect(await stops()).toEqual([RUST]))
    })
  })

  describe("given the app's answers to lesson 1 queued", () => {
    it('should name the lesson finished, with no Delete', async () => {
      // Given
      const queued = new Transcript({ ...WRITING, seq: Seq.make(2), queued: [FINISH_QUEUED] })

      // When
      renderAt(`/dojos/${RUST}/`, { dojos: [WORKING_DOJO], transcripts: [[RUST, queued]] })

      // Then
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))
      expect(queuedMessages()).toEqual([
        { text: 'Lesson 1 finished', status: 'Queued', deletable: false },
      ])
    })
  })

  describe("given the app's answers to lesson 1 sent", () => {
    it("should mark the lesson finished between rules, not as the learner's message", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, ASKED]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      emit({
        _tag: 'LessonFinished',
        dojoId: RUST,
        seq: Seq.make(5),
        number: LessonNumber.make(1),
      })

      // Then
      await waitFor(() => expect(eventTexts()).toEqual(['Lesson 1 finished']))
      expect(threadTexts()).toEqual(['Hola, ¿para qué?'])
    })
  })

  describe('given a message queued', () => {
    it('should remove it from the thread once deleted', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, QUEUED]],
      })
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))

      // When
      await user.click(screen.getByRole('button', { name: 'Delete' }))

      // Then
      await waitFor(() => expect(queuedMessages()).toEqual([]))
      expect(threadTexts()).toEqual(['Busco guías.'])
    })

    it("should show it as the learner's once it went", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')
      emit({ _tag: 'MessageQueued', dojoId: RUST, seq: Seq.make(2), ...QUEUED_A })
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })
      emit({ _tag: 'QueuedMessageSent', dojoId: RUST, seq: Seq.make(4), id: QUEUED_A.id })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(5), turn: 'tutor' })

      // Then
      await waitFor(() => expect(queuedMessages()).toEqual([]))
      expect(threadTexts()).toEqual(['Busco guías.', 'a'])
    })

    it("should mark the lesson finished, between rules, once the app's answers went", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')
      emit({ _tag: 'MessageQueued', dojoId: RUST, seq: Seq.make(2), ...FINISH_QUEUED })
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })
      emit({ _tag: 'QueuedMessageSent', dojoId: RUST, seq: Seq.make(4), id: FINISH_QUEUED.id })

      // Then
      await waitFor(() => expect(queuedMessages()).toEqual([]))
      expect({ thread: threadTexts(), events: eventTexts() }).toEqual({
        thread: ['Busco guías.'],
        events: ['Lesson 1 finished'],
      })
    })

    it('should drop it once main says it was deleted', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, QUEUED]],
      })
      await waitFor(() => expect(queuedMessages()).toHaveLength(1))

      // When
      emit({ _tag: 'QueuedMessageDeleted', dojoId: RUST, seq: Seq.make(3), id: QUEUED_A.id })

      // Then
      await waitFor(() => expect(queuedMessages()).toEqual([]))
    })
  })
})

describe("InterviewPage's failed turns", () => {
  describe("given the tutor's turn fails on a usage limit until 18:00", () => {
    it('should say so in plain words, with Try again', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')

      // When
      failWith(emit, 'usage-limit', SIX_PM.toISOString())

      // Then
      await screen.findByText("You've hit your usage limit until 18:00")
      expect(failureState()).toEqual({
        thread: ['Busco guías.'],
        tryAgain: true,
        composer: 'true',
      })
    })
  })

  describe.each([
    ['connection', 'Lost connection'],
    ['crash', 'Your tutor stopped unexpectedly'],
  ] as const)("given the tutor's turn fails as %s", (failure, line) => {
    it(`should say "${line}", with Try again and the composer enabled`, async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')

      // When
      failWith(emit, failure, null)

      // Then
      await screen.findByText(line)
      expect(failureState()).toEqual({
        thread: ['Busco guías.'],
        tryAgain: true,
        composer: 'true',
      })
    })
  })

  describe("given the tutor's turn fails to authenticate", () => {
    it('should leave Try again out, for Reconnect', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')

      // When
      failWith(emit, 'auth', null)

      // Then
      await screen.findByText("Your tutor can't connect to Claude")
      expect(failureState().tryAgain).toEqual(false)
    })

    it('should block the composer and offer Reconnect, with the Claude Code login in use', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')

      // When
      failWith(emit, 'auth', null)

      // Then
      await screen.findByText("Your tutor can't connect to Claude")
      expect(reconnectState()).toEqual({
        detail: 'The Claude Code login on this Mac has expired. Your answers are saved.',
        reconnect: true,
        composer: 'false',
        placeholder: 'Reconnect to keep talking',
      })
    })

    it('should say the key was rejected, with the API key in use', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
        connection: new Connection({ inUse: 'api-key', hasApiKey: true }),
      })
      await screen.findByText('Busco guías.')

      // When
      failWith(emit, 'auth', null)

      // Then
      await screen.findByText("Your tutor can't connect to Claude")
      expect(reconnectState()).toEqual({
        detail: 'The API key was rejected. Your answers are saved.',
        reconnect: true,
        composer: 'false',
        placeholder: 'Reconnect to keep talking',
      })
    })
  })

  describe('given a turn that failed to authenticate', () => {
    it('should open the panel on the problem on Reconnect, which Esc leaves open', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, AUTH_FAILED]],
      })

      // When
      await user.click(await screen.findByRole('button', { name: 'Reconnect' }))
      await screen.findByRole('region', { name: 'Reconnect Claude' })
      await user.keyboard('{Escape}')

      // Then
      const panel = screen.getByRole('region', { name: 'Reconnect Claude' })
      expect({
        description: hasText(
          panel,
          'Your tutor stopped mid-conversation. Fix the connection and it picks up where it left off.',
        ),
        problem: hasText(panel, 'The login on this Mac has expired'),
        steps: hasText(panel, 'Open Terminal, run claude and sign in again, then check.'),
        checkAgain: within(panel).queryByRole('button', { name: 'Check again' }) !== null,
      }).toEqual({ description: true, problem: true, steps: true, checkAgain: true })
    })

    it('should close the panel once the check passes, and let the learner go on', async () => {
      // Given
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, AUTH_FAILED]],
        claudeCodeLogin: true,
      })
      await user.click(await screen.findByRole('button', { name: 'Reconnect' }))
      const panel = await screen.findByRole('region', { name: 'Reconnect Claude' })

      // When
      await user.click(within(panel).getByRole('button', { name: 'Check again' }))

      // Then
      await screen.findByText('Reconnected with your Claude Code login')
      expect({
        panel: screen.queryByRole('region', { name: 'Reconnect Claude' }) !== null,
        reconnect: screen.queryByRole('button', { name: 'Reconnect' }) !== null,
        composer: composerState(),
      }).toEqual({
        panel: false,
        reconnect: false,
        composer: { editable: 'true', placeholder: 'Answer your tutor…' },
      })
    })
  })

  describe('given a turn that failed', () => {
    it('should ask main to retry it on Try again', async () => {
      // Given
      const { user, retries } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, FAILED]],
      })

      // When
      await user.click(await screen.findByRole('button', { name: 'Try again' }))

      // Then
      await waitFor(async () => expect(await retries()).toEqual([RUST]))
    })

    it('should leave Try again out once the learner wrote after it', async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, FAILED]],
      })
      await screen.findByRole('button', { name: 'Try again' })

      // When
      emit({
        _tag: 'LearnerMessage',
        dojoId: RUST,
        seq: Seq.make(5),
        segments: [{ _tag: 'Text', text: '¿Sigues?' }],
      })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(6), turn: 'tutor' })

      // Then
      await screen.findByText('¿Sigues?')
      expect({ line: screen.queryByText('Lost connection') !== null, ...failureState() }).toEqual({
        line: true,
        thread: ['Busco guías.', '¿Sigues?'],
        tryAgain: false,
        composer: 'true',
      })
    })
  })
})

describe('InterviewPage without Claude Code', () => {
  describe('given a Dojo and no Claude Code on this Mac', () => {
    it('should say so above the composer, which takes no text', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, { ...onSonnetHigh('learner'), claudeCode: 'missing' })

      // When
      await screen.findByText('Dojo needs Claude Code')

      // Then
      expect(composerState()).toEqual({
        editable: 'false',
        placeholder: 'Get Claude Code ready to keep talking',
      })
    })

    it('should go on, with its models listed, once Check again finds it', async () => {
      // Given
      const { user, setClaudeCode } = renderAt(`/dojos/${RUST}/`, {
        ...onSonnetHigh('learner'),
        claudeCode: 'missing',
      })
      const checkAgain = await screen.findByRole('button', { name: 'Check again' })
      setClaudeCode('ready')

      // When
      await user.click(checkAgain)

      // Then
      await screen.findByRole('button', { name: 'Sonnet 5.5 High' })
      expect({
        notice: screen.queryByText('Dojo needs Claude Code') !== null,
        composer: composerState(),
      }).toEqual({
        notice: false,
        composer: { editable: 'true', placeholder: 'Answer your tutor…' },
      })
    })
  })

  describe('given a Claude Code removed once the Dojo is open', () => {
    it('should say so on a message, giving it back to the composer', async () => {
      // Given
      const { user, sent, setClaudeCode } = renderAt(`/dojos/${RUST}/`, {
        dojos: [LONG_DOJO],
        transcripts: [[RUST, ASKED]],
      })
      await focusedComposer()
      setClaudeCode('missing')

      // When
      await user.keyboard('Para un ESP32{Enter}')

      // Then
      await screen.findByText('Dojo needs Claude Code')
      expect({ sent: await sent(), thread: threadTexts(), composer: composerText() }).toEqual({
        sent: [],
        thread: ['Hola, ¿para qué?'],
        composer: 'Para un ESP32',
      })
    })

    it('should send that message once Check again finds it', async () => {
      // Given
      const { user, sent, setClaudeCode } = renderAt(`/dojos/${RUST}/`, {
        dojos: [LONG_DOJO],
        transcripts: [[RUST, ASKED]],
      })
      await focusedComposer()
      setClaudeCode('missing')
      await user.keyboard('Para un ESP32{Enter}')
      const checkAgain = await screen.findByRole('button', { name: 'Check again' })
      setClaudeCode('ready')

      // When
      await user.click(checkAgain)
      await waitFor(() => expect(composerState().editable).toEqual('true'))
      await user.click(screen.getByRole('button', { name: 'Send' }))

      // Then
      await waitFor(async () => expect((await sent()).length).toEqual(1))
      expect({ sent: await sent(), composer: composerText() }).toEqual({
        sent: [{ dojoId: RUST, message: [{ _tag: 'Text', text: 'Para un ESP32' }] }],
        composer: '',
      })
    })

    it("should say so when the tutor's turn fails for want of it", async () => {
      // Given
      const { emit, setClaudeCode } = renderAt(`/dojos/${RUST}/`, {
        dojos: [WORKING_DOJO],
        transcripts: [[RUST, WRITING]],
      })
      await screen.findByText('Busco guías.')
      setClaudeCode('missing')

      // When
      failWith(emit, 'provider-unavailable', null)

      // Then
      await screen.findByText('Dojo needs Claude Code')
      expect({
        line: screen.queryByText('Your tutor needs Claude Code') !== null,
        ...failureState(),
      }).toEqual({ line: true, thread: ['Busco guías.'], tryAgain: true, composer: 'false' })
    })

    it('should say so on Try again', async () => {
      // Given
      const { user, retries, setClaudeCode } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, FAILED]],
      })
      const tryAgain = await screen.findByRole('button', { name: 'Try again' })
      setClaudeCode('missing')

      // When
      await user.click(tryAgain)

      // Then
      await screen.findByText('Dojo needs Claude Code')
      expect(await retries()).toEqual([])
    })
  })
})

describe('InterviewPage after Dojo quit mid-turn', () => {
  describe("given a transcript whose tutor's turn Dojo stopped when it quit", () => {
    it('should say so after what the tutor wrote, with no Try again', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...WORKING_DOJO, turn: 'learner' })],
        transcripts: [[RUST, STOPPED_ON_QUIT]],
      })

      // When
      const line = await screen.findByText('Stopped when Dojo quit')

      // Then
      expect({
        after: Boolean(
          screen.getByText('Busco guías.').compareDocumentPosition(line) &
          Node.DOCUMENT_POSITION_FOLLOWING,
        ),
        ...failureState(),
      }).toEqual({
        after: true,
        thread: ['Busco guías.'],
        tryAgain: false,
        composer: 'true',
      })
    })
  })
})

describe("InterviewPage's conversation, longer than the thread", () => {
  afterEach(() => vi.restoreAllMocks())

  describe('given a Dojo opened on a long conversation', () => {
    it('should open at the newest item', async () => {
      // Given
      layOutThreads()

      // When
      renderAt(`/dojos/${RUST}/`, { dojos: [LONG_DOJO], transcripts: [[RUST, LONG]] })
      await screen.findByText('¿Y el reloj?')

      // Then
      expect(hiddenBelow(threadScroll())).toEqual(0)
    })
  })

  describe('given the learner reads at the bottom of the thread', () => {
    it('should keep the newest tool line, divider and streamed text in view', async () => {
      // Given
      layOutThreads()
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...LONG_DOJO, turn: 'tutor' })],
        transcripts: [[RUST, new Transcript({ ...LONG, turn: 'tutor' })]],
      })
      await screen.findByText('¿Y el reloj?')
      const scroll = threadScroll()

      // When
      emit(searched(7, 'running'))
      const afterTool = hiddenBelow(scroll)
      emit({
        _tag: 'LessonFinished',
        dojoId: RUST,
        seq: Seq.make(8),
        number: LessonNumber.make(1),
      })
      const afterDivider = hiddenBelow(scroll)
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(9), text: 'Encontré' })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(10), text: ' cinco guías.' })

      // Then
      await screen.findByText('Encontré cinco guías.')
      expect({ afterTool, afterDivider, afterText: hiddenBelow(scroll) }).toEqual({
        afterTool: 0,
        afterDivider: 0,
        afterText: 0,
      })
    })

    it('should follow from a few pixels above the bottom', async () => {
      // Given
      layOutThreads()
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...LONG_DOJO, turn: 'tutor' })],
        transcripts: [[RUST, new Transcript({ ...LONG, turn: 'tutor', tutorWriting: true })]],
      })
      await screen.findByText('¿Y el reloj?')
      const scroll = threadScroll()
      scrollTo(scroll, scroll.scrollHeight - scroll.clientHeight - 20)

      // When
      emit({
        _tag: 'TutorTextDelta',
        dojoId: RUST,
        seq: Seq.make(7),
        text: ' ¿Lo tienes?',
      })

      // Then
      await screen.findByText('¿Y el reloj? ¿Lo tienes?')
      expect(hiddenBelow(scroll)).toEqual(0)
    })
  })

  describe('given the learner scrolled up to read', () => {
    it('should leave them where they are as the tutor writes', async () => {
      // Given
      layOutThreads()
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...LONG_DOJO, turn: 'tutor' })],
        transcripts: [[RUST, new Transcript({ ...LONG, turn: 'tutor' })]],
      })
      await screen.findByText('¿Y el reloj?')
      const scroll = threadScroll()
      scrollTo(scroll, 40)

      // When
      emit(searched(7, 'running'))
      emit({
        _tag: 'TutorTextDelta',
        dojoId: RUST,
        seq: Seq.make(8),
        text: 'Encontré cinco guías.',
      })

      // Then
      await screen.findByText('Encontré cinco guías.')
      expect(scroll.scrollTop).toEqual(40)
    })

    it('should bring them to the bottom with their own message', async () => {
      // Given
      layOutThreads()
      const { user } = renderAt(`/dojos/${RUST}/`, {
        dojos: [LONG_DOJO],
        transcripts: [[RUST, LONG]],
      })
      await focusedComposer()
      const scroll = threadScroll()
      scrollTo(scroll, 40)

      // When
      await user.keyboard('Un DS3231{Enter}')

      // Then
      await screen.findByText('Un DS3231')
      expect(hiddenBelow(scroll)).toEqual(0)
    })
  })
})

const LONG_DOJO = new Dojo({
  id: RUST,
  name: 'Rust para firmware',
  phase: 'planning',
  turn: 'learner',
})

const LONG = new Transcript({
  seq: Seq.make(6),
  turn: 'learner',
  items: [
    { kind: 'message', role: 'tutor', text: 'Hola, ¿para qué?' },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Para un ESP32' }] },
    { kind: 'message', role: 'tutor', text: '¿Qué quieres que haga?' },
    { kind: 'message', role: 'learner', segments: [{ _tag: 'Text', text: 'Leer un sensor' }] },
    { kind: 'message', role: 'tutor', text: '¿Cada cuánto?' },
    { kind: 'message', role: 'tutor', text: '¿Y el reloj?' },
  ],
  queued: [],
})

// happy-dom lays nothing out, so each thread shows 300px, and each item takes 100px plus 1px per
// character, which lets a streamed delta grow it too.
function layOutThreads() {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(300)
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return Array.from(this.querySelectorAll("[role='log'] > *")).reduce(
      (height, item) => height + 100 + (item.textContent?.length ?? 0),
      0,
    )
  })
}

function threadScroll() {
  const scroll = screen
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

const STOPPED_ON_QUIT = new Transcript({
  seq: Seq.make(2),
  turn: 'learner',
  items: [{ kind: 'message', role: 'tutor', text: 'Busco guías.' }, { kind: 'stopped-on-quit' }],
  queued: [],
})

const SIX_PM = new Date(2026, 11, 20, 18, 0)

const AUTH_FAILED = new Transcript({
  seq: Seq.make(4),
  turn: 'learner',
  items: [
    { kind: 'message', role: 'tutor', text: 'Busco guías.' },
    { kind: 'failure', failure: 'auth', retryAt: null },
  ],
  queued: [],
})

// The auth failure's second line, whether it offers Reconnect, and what the composer says.
function reconnectState() {
  const { editable, placeholder } = composerState()
  return {
    detail:
      [
        'The Claude Code login on this Mac has expired. Your answers are saved.',
        'The API key was rejected. Your answers are saved.',
      ].find((text) => screen.queryByText(text) !== null) ?? null,
    reconnect: screen.queryByRole('button', { name: 'Reconnect' }) !== null,
    composer: editable,
    placeholder,
  }
}

function composerText() {
  return screen.getByRole('textbox', { name: 'Message your tutor' }).textContent
}

// Whether the composer takes text, and the placeholder it shows.
function composerState() {
  const composer = screen.getByRole('textbox', { name: 'Message your tutor' })
  return {
    editable: composer.getAttribute('contenteditable'),
    placeholder:
      [
        'Reconnect to keep talking',
        'Get Claude Code ready to keep talking',
        'Answer your tutor…',
      ].find((text) => screen.queryByText(text) !== null) ?? null,
  }
}

// Some element inside reads exactly this, even across inline code.
function hasText(container: HTMLElement, text: string) {
  return [...container.querySelectorAll('*')].some((element) => element.textContent === text)
}

const FAILED = new Transcript({
  seq: Seq.make(4),
  turn: 'learner',
  items: [
    { kind: 'message', role: 'tutor', text: 'Busco guías.' },
    { kind: 'failure', failure: 'connection', retryAt: null },
  ],
  queued: [],
})

// Main ends the tutor's turn in WRITING with a failure.
function failWith(
  emit: (event: Api.DojoEventDto) => void,
  failure: Api.TurnFailure,
  retryAt: string | null,
) {
  emit({ _tag: 'TurnFailed', dojoId: RUST, seq: Seq.make(2), failure, retryAt })
  emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })
}

// The conversation's messages, whether it offers Try again, and whether the composer takes text.
function failureState() {
  return {
    thread: threadTexts(),
    tryAgain: screen.queryByRole('button', { name: 'Try again' }) !== null,
    composer: screen
      .getByRole('textbox', { name: 'Message your tutor' })
      .getAttribute('contenteditable'),
  }
}

const WORKING_DOJO = new Dojo({
  id: RUST,
  name: 'Rust para firmware',
  phase: 'planning',
  turn: 'tutor',
})

const WRITING = new Transcript({
  seq: Seq.make(1),
  turn: 'tutor',
  items: [{ kind: 'message', role: 'tutor', text: 'Busco guías.' }],
  queued: [],
})

const QUEUED_A = {
  id: QueuedMessageId.make('5b1e2f3a-4c5d-4e6f-8a7b-9c0d1e2f3a4b'),
  segments: [{ _tag: 'Text' as const, text: 'a' }],
  from: 'learner' as const,
  lessonFinished: null,
}

const FINISH_QUEUED = {
  id: QueuedMessageId.make('6c2f3a4b-5d6e-4f7a-8b9c-0d1e2f3a4b5c'),
  segments: [
    {
      _tag: 'Text' as const,
      text: 'The learner finished lesson 1. Their answers, by block:\n\n```json\n[{ "id": "w1", "type": "quiz", "unanswered": true }]\n```',
    },
  ],
  from: 'app' as const,
  lessonFinished: LessonNumber.make(1),
}

const QUEUED = new Transcript({
  seq: Seq.make(2),
  turn: 'tutor',
  items: [{ kind: 'message', role: 'tutor', text: 'Busco guías.' }],
  queued: [QUEUED_A],
})

function onSonnetHigh(turn: 'learner' | 'tutor') {
  return {
    dojos: [
      new Dojo({
        id: RUST,
        name: 'Rust para firmware',
        phase: 'planning',
        turn,
        model: ModelId.make('sonnet'),
        effort: 'high',
      }),
    ],
    transcripts: [
      [RUST, new Transcript({ seq: Seq.make(4), turn, items: [], queued: [] })],
    ] as const,
    models: [SONNET, HAIKU],
  }
}

// Base UI gives a tooltip no role, so it is found by the slot its content carries.
function tooltip() {
  return waitFor(() => {
    const content = document.querySelector<HTMLElement>('[data-slot="tooltip-content"]')
    expect(content).not.toBeNull()
    return content as HTMLElement
  })
}

const WORKING = 'Your tutor is working. A change applies from its next turn.'
const NOTES = [
  'Quick answers, less thinking',
  'A good balance for chatting',
  'Careful lessons and feedback',
  'Harder topics, slower',
  'The most thorough, the slowest',
  'The model decides',
]

// The menu's models, effort segments, the chosen level's note, the reset button, whether it says
// the change waits for the next turn, and its footer.
function menuState(menu: HTMLElement) {
  const inMenu = within(menu)
  const models = inMenu.queryByRole('radiogroup', { name: 'Model' })
  const efforts = inMenu.queryByRole('radiogroup', { name: 'Effort' })
  const reset = inMenu.queryByRole('button', { name: /default/i })
  return {
    models: (models === null ? [] : within(models).getAllByRole('radio')).map((radio) => ({
      name: radio.querySelector('[data-model-name]')?.textContent,
      description: radio.querySelector('[data-model-description]')?.textContent,
      checked: radio.getAttribute('aria-checked') === 'true',
    })),
    efforts: (efforts === null ? [] : within(efforts).getAllByRole('radio')).map((radio) => ({
      name: radio.textContent,
      checked: radio.getAttribute('aria-checked') === 'true',
    })),
    note: NOTES.find((note) => inMenu.queryByText(note) !== null) ?? null,
    reset: reset?.textContent ?? null,
    working: inMenu.queryByText(WORKING) !== null,
    footer: inMenu.queryByText('More providers later')?.textContent ?? null,
  }
}

describe('OverviewPage', () => {
  describe('given the interview, with no mission yet', () => {
    it('should keep the thread in the centre, with no chat column', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })

      // When
      await screen.findByText('Hola, ¿para qué?')

      // Then
      expect(moveState()).toEqual({
        centreThread: ['Hola, ¿para qué?'],
        chatThread: null,
        overview: null,
        flash: false,
      })
    })

    it('should move the conversation aside once the tutor saves a valid mission', async () => {
      // Given
      const { emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      setMission(RUST, MISSION)
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })
      await waitFor(() => expect(moveState().flash).toBe(true))
      expect(moveState()).toEqual({
        centreThread: null,
        chatThread: ['Hola, ¿para qué?'],
        overview: 'Rust para firmware en ESP32',
        flash: true,
      })
    })

    it("should keep the learner's unsent text when the conversation moves to the chat column", async () => {
      // Given
      const { user, emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await focusedComposer()
      await user.keyboard('Para un ESP32')

      // When
      setMission(RUST, MISSION)
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })

      // Then
      const chat = await screen.findByRole('complementary')
      await waitFor(() =>
        expect(within(chat).getByRole('textbox', { name: 'Message your tutor' }).textContent).toBe(
          'Para un ESP32',
        ),
      )
    })

    it('should slide the interview out of the centre before the Overview takes its place', async () => {
      // Given
      const { emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      setMission(RUST, MISSION)
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })

      // Then
      await waitFor(() =>
        expect(exitState()).toEqual({
          centreThread: ['Hola, ¿para qué?'],
          leaving: true,
          overview: null,
        }),
      )
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })
      expect(exitState()).toEqual({ centreThread: null, leaving: false, overview: MISSION.name })
    })

    it('should not flash the Mission tile again after the learner leaves the Overview and comes back', async () => {
      // Given
      const { user, emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await screen.findByText('Hola, ¿para qué?')
      setMission(RUST, MISSION)
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })
      await waitFor(() => expect(moveState().flash).toBe(true))

      // When
      const sidebar = screen.getByRole('navigation')
      await user.click(within(sidebar).getByRole('link', { name: 'Mission' }))
      await screen.findByRole('heading', { level: 1, name: 'Mission' })
      await user.click(within(sidebar).getByRole('link', { name: 'Overview' }))

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })
      await act(nextFrame)
      expect(moveState().flash).toBe(false)
    })

    it('should move it without the flash when the learner prefers reduced motion', async () => {
      // Given
      prefersReducedMotion()
      const { emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      setMission(RUST, MISSION)
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })
      await act(nextFrame)
      expect(moveState()).toEqual({
        centreThread: null,
        chatThread: ['Hola, ¿para qué?'],
        overview: 'Rust para firmware en ESP32',
        flash: false,
      })
    })

    it('should keep the interview when the mission breaks its contract', async () => {
      // Given
      const { emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({ id: RUST, name: 'Rust para firmware', phase: 'planning', turn: 'learner' }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, { kind: 'missing' }]],
      })
      await screen.findByText('Hola, ¿para qué?')

      // When
      setMission(RUST, { kind: 'raw', markdown: '# Draft\nSome text' })
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })
      await act(nextFrame)

      // Then
      expect(moveState()).toEqual({
        centreThread: ['Hola, ¿para qué?'],
        chatThread: null,
        overview: null,
        flash: false,
      })
    })
  })

  describe('given a Dojo opened with its mission already saved', () => {
    it('should open on the Overview, with the thread in the chat column and no flash', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })
      await act(nextFrame)

      // Then
      expect(moveState()).toEqual({
        centreThread: null,
        chatThread: ['Hola, ¿para qué?'],
        overview: 'Rust para firmware en ESP32',
        flash: false,
      })
    })
  })

  describe('given a Dojo whose saved mission the tutor then breaks', () => {
    it('should keep the Overview, showing the mission as the tutor wrote it', async () => {
      // Given
      const { emit, setMission } = renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })

      // When
      setMission(RUST, { kind: 'raw', markdown: 'Quiero **Rust** en mi ESP32.' })
      emit({ _tag: 'DojoFileChanged', dojoId: RUST, seq: Seq.make(4), file: 'mission' })

      // Then
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware' })
      expect({
        ...moveState(),
        mission: within(screen.getByRole('region', { name: 'Mission' })).getByText(/Quiero/)
          .textContent,
      }).toEqual({
        centreThread: null,
        chatThread: ['Hola, ¿para qué?'],
        overview: 'Rust para firmware',
        flash: false,
        mission: 'Quiero Rust en mi ESP32.',
      })
    })
  })

  describe('given the chat in its column', () => {
    it("should name the tutor and say whose turn it is in the chat's bar, beside its toggle", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })

      // Then
      const chat = screen.getByRole('complementary', { name: 'Chat' })
      expect({
        bar: within(chat).getByRole('button', { name: 'Hide chat' }).parentElement?.textContent,
        tutorLabels: within(chat).getAllByText('Tutor').length,
      }).toEqual({ bar: 'TutorPlanningYour turn', tutorLabels: 1 })
    })
  })

  describe('given a conversation longer than the chat column', () => {
    afterEach(() => vi.restoreAllMocks())

    it('should keep the newest item in view as the tutor writes', async () => {
      // Given
      layOutThreads()
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...LONG_DOJO, turn: 'tutor', missionSaved: true })],
        transcripts: [[RUST, new Transcript({ ...LONG, turn: 'tutor' })]],
        missions: [[RUST, MISSION]],
      })
      const chat = await screen.findByRole('complementary', { name: 'Chat' })
      await within(chat).findByText('¿Y el reloj?')
      const scroll = threadScroll()
      const opened = hiddenBelow(scroll)

      // When
      emit({
        _tag: 'LessonFinished',
        dojoId: RUST,
        seq: Seq.make(7),
        number: LessonNumber.make(1),
      })
      emit({ _tag: 'TutorTextDelta', dojoId: RUST, seq: Seq.make(8), text: 'Noted.' })

      // Then
      await screen.findByText('Noted.')
      expect({ opened, written: hiddenBelow(scroll) }).toEqual({ opened: 0, written: 0 })
    })
  })

  describe('given a planning Dojo with only its mission', () => {
    it('should say what is coming in each tile', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })

      // Then
      expect(overviewState()).toEqual({
        subheading: 'Setting up with your tutor',
        tiles: {
          Mission: 'See allQuiero llevar mi firmware de C a Rust.Un blinky.Un sensor por I2C.',
          'Lesson 1': 'Agreed with you in the chat, once the mission and resources are in.',
          Resources: 'Found after the mission.',
          References: 'Written by your tutor as lessons go.',
          'Learning records':
            'What you learn, already know or get wrong, from your first lesson on.',
        },
      })
    })

    it('should say the resources are being searched while the tutor works', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'tutor',
            missionSaved: true,
          }),
        ],
        transcripts: [
          [
            RUST,
            new Transcript({ seq: Seq.make(5), turn: 'tutor', items: ASKED.items, queued: [] }),
          ],
        ],
        missions: [[RUST, MISSION]],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })

      // Then
      expect(overviewState().tiles.Resources).toEqual('Searching')
    })

    it("should dim the views whose file doesn't exist yet in the sidebar", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })

      // When
      await screen.findByRole('heading', { level: 1, name: 'Rust para firmware en ESP32' })

      // Then
      expect(sidebarState()).toEqual({
        views: {
          Overview: 'enabled',
          Mission: 'enabled',
          Resources: 'disabled',
          'Learning records': 'disabled',
          References: 'disabled',
        },
        lessons: 'None yet',
      })
    })
  })
  describe('given a planning Dojo whose tutor proposed lesson 1', () => {
    it("should show the proposal in the lesson tile, waiting for the learner's OK", async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [PLANNING],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        lessons: [[RUST, [OWNERSHIP]]],
      })

      // When
      await screen.findByRole('region', { name: 'Lesson 1, proposed' })

      // Then
      expect(overviewState().tiles['Lesson 1, proposed']).toEqual(
        'Waiting for your OKOwnershipPredict moves15 min',
      )
    })

    it('should list it in the sidebar as being agreed', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [PLANNING],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        lessons: [[RUST, [OWNERSHIP]]],
      })

      // When
      await screen.findByRole('region', { name: 'Lesson 1, proposed' })

      // Then
      await waitFor(() =>
        expect(lessonItems()).toEqual([
          { text: '1Being agreed', href: `/dojos/${RUST}/lessons/1/` },
        ]),
      )
    })
  })

  describe('given the tutor writes the proposed lesson 1 while the Overview is open', () => {
    it("should show the draft's title in the lesson tile, with the tutor writing", async () => {
      // Given
      const { emit } = renderAt(`/dojos/${RUST}/`, {
        dojos: [PLANNING],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        lessons: [[RUST, [OWNERSHIP]]],
      })
      await screen.findByRole('region', { name: 'Lesson 1, proposed' })

      // When
      emit({
        _tag: 'DraftUpdated',
        dojoId: RUST,
        number: LessonNumber.make(1),
        title: 'Ownership and borrowing',
        blocks: [],
      })

      // Then
      await waitFor(() =>
        expect(overviewState().tiles['Lesson 1, proposed']).toEqual(
          'Your tutor is writingOwnership and borrowingPredict moves15 min',
        ),
      )
      const tile = screen.getByRole('region', { name: 'Lesson 1, proposed' })
      expect(tile.querySelector<HTMLElement>("[data-slot='turn-marker']")?.dataset.turn).toEqual(
        'tutor',
      )
    })
  })

  describe('given a studying Dojo with lesson 1 published', () => {
    it('should show the lesson in the lesson tile, and list it by its title', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [new Dojo({ ...PLANNING, phase: 'studying' })],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        lessons: [[RUST, [{ ...OWNERSHIP, status: 'published' }]]],
      })

      // When
      await screen.findByRole('region', { name: 'Lesson 1' })

      // Then
      expect(overviewState().tiles['Lesson 1']).toEqual('OwnershipPredict moves15 min')
      await waitFor(() =>
        expect(lessonItems()).toEqual([{ text: '1Ownership', href: `/dojos/${RUST}/lessons/1/` }]),
      )
    })
  })

  describe('given the tutor proposes lesson 1 while the Overview is open', () => {
    it('should fill the lesson tile in', async () => {
      // Given
      const { emit, setLessons } = renderAt(`/dojos/${RUST}/`, {
        dojos: [PLANNING],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
      })
      await screen.findByRole('region', { name: 'Lesson 1' })

      // When
      setLessons(RUST, [OWNERSHIP])
      emit({ _tag: 'LessonProposed', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      await screen.findByRole('region', { name: 'Lesson 1, proposed' })
      expect(lessonItems()).toEqual([{ text: '1Being agreed', href: `/dojos/${RUST}/lessons/1/` }])
    })
  })

  describe('given a planning Dojo with its mission and resources', () => {
    it('should list the sources in the Resources tile, with See all', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        resources: [[RUST, RESOURCES]],
      })

      // When
      const tile = await screen.findByRole('region', { name: 'Resources' })

      // Then
      expect({
        sources: within(tile)
          .getAllByRole('listitem')
          .map((item) => item.textContent),
        seeAll: within(tile).getByRole('link', { name: 'See all' }).getAttribute('href'),
      }).toEqual({
        sources: ['The Rust Book, ch. 4–10', 'Rust Embedded on Matrix'],
        seeAll: `/dojos/${RUST}/resources/`,
      })
    })

    it('should enable Resources in the sidebar', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, {
        dojos: [
          new Dojo({
            id: RUST,
            name: 'Rust para firmware en ESP32',
            phase: 'planning',
            turn: 'learner',
            missionSaved: true,
          }),
        ],
        transcripts: [[RUST, ASKED]],
        missions: [[RUST, MISSION]],
        resources: [[RUST, RESOURCES]],
      })

      // When
      await screen.findByRole('region', { name: 'Resources' })

      // Then
      await waitFor(() => expect(sidebarState().views.Resources).toEqual('enabled'))
    })
  })

  describe('given a studying Dojo with eight learning records and two references', () => {
    it('should show the latest three records still current, with See all', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, STUDYING)

      // When
      const latest = await screen.findByRole('region', { name: 'Latest learning records' })

      // Then
      expect({
        subheading: overviewState().subheading,
        records: within(latest)
          .getAllByRole('article')
          .map((card) => within(card).getByRole('heading', { level: 3 }).textContent),
        seeAll: [within(latest).getByRole('link', { name: 'See all 8' }).getAttribute('href')],
      }).toEqual({
        subheading: '8 learning records',
        records: ['Registro 8', 'Registro 7', 'Registro 5'],
        seeAll: [`/dojos/${RUST}/records/`],
      })
    })

    it('should list the references in their tile, each opening in the reader, with See all', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, STUDYING)

      // When
      const tile = await screen.findByRole('region', { name: 'References' })

      // Then
      expect(
        within(tile)
          .getAllByRole('link')
          .map((link) => [link.textContent, link.getAttribute('href')]),
      ).toEqual([
        ['See all', `/dojos/${RUST}/references/`],
        ['glossary', `/dojos/${RUST}/references/glossary/`],
        ['Ownership cheat sheet', `/dojos/${RUST}/references/ownership/`],
      ])
    })

    it('should count the records and references in the sidebar, both enabled', async () => {
      // Given
      renderAt(`/dojos/${RUST}/`, STUDYING)

      // When
      await screen.findByRole('region', { name: 'Latest learning records' })

      // Then
      await waitFor(() =>
        expect(sidebarState().views).toEqual({
          Overview: 'enabled',
          Mission: 'enabled',
          Resources: 'disabled',
          'Learning records 8': 'enabled',
          'References 2': 'enabled',
        }),
      )
    })
  })
})

const PLANNING = new Dojo({
  id: RUST,
  name: 'Rust para firmware en ESP32',
  phase: 'planning',
  turn: 'learner',
  missionSaved: true,
})

const OWNERSHIP: OutlinedLessonSummary = {
  number: LessonNumber.make(1),
  status: 'proposed',
  title: 'Ownership',
  objective: 'Predict moves',
  duration: 15,
  warmup: null,
}

const MISSION: ValidMission = {
  kind: 'valid',
  name: 'Rust para firmware en ESP32',
  why: 'Quiero llevar mi firmware de C a Rust.',
  successLooksLike: ['Un blinky.', 'Un sensor por I2C.'],
  constraints: ['5 horas por semana.'],
  outOfScope: ['Bluetooth.'],
}

const RESOURCES: Resources = {
  kind: 'valid',
  toLearnFrom: [
    {
      title: 'The Rust Book, ch. 4–10',
      url: 'https://doc.rust-lang.org/book/',
      primary: true,
      note: 'why it is here and how to use it.',
    },
  ],
  peopleToAsk: [
    {
      title: 'Rust Embedded on Matrix',
      url: 'https://matrix.to/#/#rust-embedded:matrix.org',
      primary: false,
      note: '…',
    },
  ],
  peopleToAskNote: '',
  stillMissing: "A paragraph on what the tutor couldn't find yet.",
}

// Records 1 to 8, newest first, where 8 supersedes 6.
const RECORDS: ReadonlyArray<LearningRecord> = [8, 7, 6, 5, 4, 3, 2, 1].map((number) => ({
  number,
  kind: 'understood',
  lesson: 1,
  title: `Registro ${number}`,
  body: `Lo que mostró en el registro ${number}.`,
  supersededBy: number === 6 ? 8 : null,
}))

const REFERENCES: ReadonlyArray<Exclude<Reference, { kind: 'missing' }>> = [
  { kind: 'raw', slug: ReferenceSlug.make('glossary'), markdown: 'Some terms.' },
  {
    kind: 'valid',
    slug: ReferenceSlug.make('ownership'),
    title: 'Ownership cheat sheet',
    markdown: 'Any Markdown.',
  },
]

const STUDYING = {
  dojos: [
    new Dojo({
      id: RUST,
      name: 'Rust para firmware en ESP32',
      phase: 'studying',
      turn: 'learner',
      missionSaved: true,
    }),
  ],
  transcripts: [[RUST, ASKED]],
  missions: [[RUST, MISSION]],
  learningRecords: [[RUST, RECORDS]],
  references: [[RUST, REFERENCES]],
} satisfies Parameters<typeof renderAt>[1]

// Where the conversation is, the Overview's heading, and whether the Mission tile flashes.
function moveState() {
  const main = screen.getByRole('main')
  const chat = screen.queryByRole('complementary', { name: 'Chat' })
  const articles = (container: HTMLElement | null) => {
    const log = container === null ? null : within(container).queryByRole('log')
    return log === null
      ? null
      : within(log)
          .queryAllByRole('article')
          .map((a) => a.textContent)
  }
  const mission = within(main).queryByRole('region', { name: 'Mission' })
  return {
    centreThread: articles(main),
    chatThread: articles(chat),
    overview: within(main).queryByRole('heading', { level: 1 })?.textContent ?? null,
    flash: mission?.hasAttribute('data-flash') ?? false,
  }
}

// Whether the interview is still in the centre and sliding out, and the Overview's heading.
function exitState() {
  const main = screen.getByRole('main')
  const log = within(main).queryByRole('log')
  return {
    centreThread:
      log === null
        ? null
        : within(log)
            .queryAllByRole('article')
            .map((a) => a.textContent),
    leaving: main.querySelector('[data-leaving]') !== null,
    overview: within(main).queryByRole('heading', { level: 1 })?.textContent ?? null,
  }
}

// The Overview's sub-heading, and each tile's text after its heading.
function overviewState() {
  const main = screen.getByRole('main')
  const heading = within(main).getByRole('heading', { level: 1 })
  return {
    subheading: heading.nextElementSibling?.textContent ?? null,
    tiles: Object.fromEntries(
      within(main)
        .getAllByRole('region')
        .map((tile) => {
          const title = within(tile).getByRole('heading', { level: 2 }).textContent ?? ''
          return [title, (tile.textContent ?? '').replace(title, '')]
        }),
    ),
  }
}

// Each view in the sidebar, enabled or disabled, and what the Lessons group lists.
function sidebarState() {
  const sidebar = screen.getByRole('navigation')
  return {
    views: Object.fromEntries(
      within(within(sidebar).getByRole('list', { name: 'This Dojo' }))
        .getAllByRole('link')
        .map((link) => [
          // The label and its count are separate words to the eye.
          [...link.children].map((part) => part.textContent).join(' ') || link.textContent,
          link.getAttribute('aria-disabled') === 'true' ? 'disabled' : 'enabled',
        ]),
    ),
    lessons: within(sidebar).getByRole('list', { name: 'Lessons' }).textContent,
  }
}

// Each lesson in the sidebar: its text and where it leads.
function lessonItems() {
  const list = within(screen.getByRole('navigation')).getByRole('list', { name: 'Lessons' })
  return within(list)
    .getAllByRole('listitem')
    .map((item) => ({
      text: item.textContent,
      href: item.querySelector('a')?.getAttribute('href') ?? null,
    }))
}

function prefersReducedMotion() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }))
}

function renderAt(
  path: string,
  main: {
    dojos: ReadonlyArray<Dojo>
    transcripts: ReadonlyArray<readonly [DojoId, Transcript]>
    missions?: ReadonlyArray<readonly [DojoId, Mission]>
    resources?: ReadonlyArray<readonly [DojoId, Resources]>
    learningRecords?: ReadonlyArray<readonly [DojoId, ReadonlyArray<LearningRecord>]>
    references?: ReadonlyArray<
      readonly [DojoId, ReadonlyArray<Exclude<Reference, { kind: 'missing' }>>]
    >
    lessons?: ReadonlyArray<readonly [DojoId, ReadonlyArray<LessonSummary>]>
    models?: ReadonlyArray<Model>
    failedModelLists?: number
    connection?: Connection
    claudeCode?: ClaudeCode['status']
    claudeCodeLogin?: boolean
  },
) {
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      InMemorySessionRepository.layer,
      InMemoryServerEventRepository.layer,
      InMemoryFilesRepository.layer,
      InMemoryLessonRepository.layer,
      InMemoryExternalLinkRepository.layer,
    ),
  )
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Effect.all([
          Ref.set(
            store.connection,
            main.connection ?? new Connection({ inUse: 'claude-code', hasApiKey: false }),
          ),
          Ref.set(store.models, main.models ?? []),
          Ref.set(store.failedModelLists, main.failedModelLists ?? 0),
          Ref.set(store.claudeCodeLogin, main.claudeCodeLogin ?? false),
        ]),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, main.dojos)),
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Ref.set(store.transcripts, new Map(main.transcripts)),
      ),
      InMemoryFilesRepository.InMemoryFilesStore.use((store) =>
        Effect.all([
          Ref.set(store.missions, new Map(main.missions ?? [])),
          Ref.set(store.resources, new Map(main.resources ?? [])),
          Ref.set(store.learningRecords, new Map(main.learningRecords ?? [])),
          Ref.set(store.references, new Map(main.references ?? [])),
        ]),
      ),
      InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
        Ref.set(store.lessons, new Map(main.lessons ?? [])),
      ),
    ]),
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
        InMemorySessionRepository.InMemorySessionStore.use((store) =>
          Ref.set(store.claudeCodeUnavailable, status !== 'ready'),
        ),
      ]),
    )
  if (main.claudeCode !== undefined) setClaudeCode(main.claudeCode)
  const queryClient = createQueryClient()
  // The models' one retry would otherwise wait a second.
  const { queries, ...defaults } = queryClient.getDefaultOptions()
  queryClient.setDefaultOptions({ ...defaults, queries: { ...queries, retryDelay: 0 } })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: 'always',
    context: { runtime, queryClient },
  })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore)
  return {
    user,
    // What main pushes may not decode, so a test can push anything.
    emit: (event: Api.DojoEventDto | Record<string, unknown>) =>
      act(() => events.emit('dojo', event)),
    // Main reads the mission written since, and saves the first valid one in the Dojo; the page
    // learns of either only from a pushed event.
    setMission: (dojoId: DojoId, mission: Mission) =>
      runtime.runSync(
        Effect.all([
          InMemoryFilesRepository.InMemoryFilesStore.use((store) =>
            Ref.update(store.missions, (missions) => new Map(missions).set(dojoId, mission)),
          ),
          InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
            Ref.update(store.dojos, (dojos) =>
              dojos.map((dojo) =>
                dojo.id === dojoId && mission.kind === 'valid'
                  ? new Dojo({ ...dojo, missionSaved: true })
                  : dojo,
              ),
            ),
          ),
        ]),
      ),
    // Main lists the lessons as they are now; the page learns of it only from a pushed event.
    setLessons: (dojoId: DojoId, lessons: ReadonlyArray<LessonSummary>) =>
      runtime.runSync(
        InMemoryLessonRepository.InMemoryLessonStore.use((store) =>
          Ref.update(store.lessons, (all) => new Map(all).set(dojoId, lessons)),
        ),
      ),
    // Main finds this Claude Code the next time it looks.
    setClaudeCode,
    setModels: (models: ReadonlyArray<Model>) =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.set(store.models, models),
        ),
      ),
    // Refetches only the list, as creating a Dojo does, with main answering `dojos`.
    reloadDojos: async (dojos: ReadonlyArray<Dojo>) => {
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos)),
      )
      await act(() => queryClient.refetchQueries({ queryKey: ['dojos'] }))
    },
    sent: () =>
      runtime.runPromise(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.sent)),
      ),
    // Each model and effort the page sent to main.
    choices: () =>
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.get(store.choices)),
      ),
    stops: () =>
      runtime.runPromise(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.stops)),
      ),
    retries: () =>
      runtime.runPromise(
        InMemorySessionRepository.InMemorySessionStore.use((store) => Ref.get(store.retries)),
      ),
  }
}

// The composer takes focus on its own, and typing before then would land outside its text.
async function focusedComposer() {
  const composer = await screen.findByRole('textbox', { name: 'Message your tutor' })
  await waitFor(() => expect(document.activeElement).toBe(composer))
  return composer
}

function pageState() {
  return {
    thread: threadTexts(),
    // Every place on the screen that says whose turn it is, so one named twice shows here.
    status: screen
      .queryAllByText(/^(your turn|tutor is working)$/i)
      .map((element) => element.textContent)
      .join(', '),
  }
}

const SEARCHED = 'Searched the web for tartine'

function searched(seq: number, status: Api.ActivityStatus): Api.ToolActivityChangedDto {
  return {
    _tag: 'ToolActivityChanged',
    dojoId: RUST,
    seq: Seq.make(seq),
    id: 't1',
    label: SEARCHED,
    status,
  }
}

// Each line's text, whether it spins, and, only when it is, that it is muted.
function activityLines() {
  const thread = screen.getByRole('log', { name: 'Conversation' })
  return within(thread)
    .queryAllByRole('status')
    .map((line) => ({
      text: line.textContent,
      spinning: within(line).queryByRole('progressbar') !== null,
      ...(line.dataset.status === 'failed' ? { muted: true } : {}),
    }))
}

// Each queued message's text, its status, and whether it can still be deleted.
function queuedMessages() {
  const list = screen.queryByRole('list', { name: 'Queued messages' })
  if (list === null) return []
  return within(list)
    .queryAllByRole('listitem')
    .map((item) => ({
      text: within(item).getByRole('article').textContent,
      status: within(item).queryByText('Queued')?.textContent,
      deletable: within(item).queryByRole('button', { name: 'Delete' }) !== null,
    }))
}

// The lines that mark what happened between the messages.
function eventTexts() {
  const thread = screen.getByRole('log', { name: 'Conversation' })
  return within(thread)
    .queryAllByRole('separator')
    .map((line) => line.textContent)
}

function threadTexts() {
  const thread = screen.getByRole('log', { name: 'Conversation' })
  return within(thread)
    .queryAllByRole('article')
    .map((message) => message.textContent)
}

// The texts of the switcher that the sidebar shows, in the order asked.
function switcherTexts(...texts: ReadonlyArray<string>) {
  const sidebar = screen.getByRole('navigation')
  return texts.filter((text) => within(sidebar).queryAllByText(text).length > 0)
}

function nextFrame() {
  return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
}
