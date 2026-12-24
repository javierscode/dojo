import type * as Api from '@dojo/api-schema'
import { DojoId, LessonNumber, Seq, type Turn } from '@dojo/api-schema'
import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import * as Deferred from 'effect/Deferred'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as ManagedRuntime from 'effect/ManagedRuntime'
import * as Ref from 'effect/Ref'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { Connection } from '@/domain/entities/connection.entity'
import { Dojo } from '@/domain/entities/dojo.entity'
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
  vi.useRealTimers()
})

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')
const GO = DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d')
const PYTHON = DojoId.make('3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f')

function rust(turn: Turn = 'tutor') {
  return new Dojo({ id: RUST, name: 'Rust', phase: 'studying', turn, missionSaved: true })
}

function go(turn: Turn = 'learner') {
  return new Dojo({ id: GO, name: 'Go', phase: 'planning', turn, missionSaved: true })
}

function python(turn: Turn = 'learner') {
  return new Dojo({ id: PYTHON, name: 'Python', phase: 'ready', turn, missionSaved: true })
}

describe('DojoSwitcher', () => {
  describe('given the switcher', () => {
    it('should say what it does', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])

      // When
      await user.hover(await switcher('Rust'))

      // Then
      expect((await tooltip()).textContent).toBe('Switch Dojo')
    })

    it('should open a menu of the Dojos, the other ones with their phase and turn, then the actions', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])

      // When
      await user.click(await switcher('Rust'))

      // Then
      expect(menuState(await menu())).toEqual({
        dojos: [
          { text: 'Rust', turn: null, current: true },
          { text: 'Go · Planning', turn: 'learner', current: false },
        ],
        archived: { text: 'Archived 0', expanded: false },
        actions: ['New Dojo ⌘N', 'Settings ⌘,'],
      })
    })
  })

  describe('given the menu open', () => {
    it('should close on Esc and give the focus back to the switcher', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      const button = await switcher('Rust')
      await user.click(button)
      await menu()

      // When
      await user.keyboard('{Escape}')

      // Then
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dojos' })).toBeNull())
      expect(document.activeElement).toBe(button)
    })

    it('should close on a click outside', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await menu()

      // When
      await user.click(screen.getByRole('main'))

      // Then
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dojos' })).toBeNull())
    })
  })

  describe('given another Dojo picked', () => {
    it('should open it', async () => {
      // Given
      const { user, router } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))

      // When
      await user.click(within(await menu()).getByRole('link', { name: /Go/ }))

      // Then
      await switcher('Go')
      expect({
        path: router.state.location.pathname,
        menu: screen.queryByRole('dialog', { name: 'Dojos' }) !== null,
      }).toEqual({ path: `/dojos/${GO}/`, menu: false })
    })
  })

  describe("given other Dojos on the learner's turn", () => {
    it('should count two of them on the badge', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go(), python()])
      await switcher('Rust')

      // When
      await user.hover(badge())

      // Then
      expect({ badge: badge().textContent, tooltip: (await tooltip()).textContent }).toEqual({
        badge: '2',
        tooltip: '2 other Dojos are waiting for you',
      })
    })

    it('should count one, leaving out the open Dojo', async () => {
      // Given
      const { user } = renderAt(RUST, [rust('learner'), go(), python('tutor')])
      await switcher('Rust')

      // When
      await user.hover(badge())

      // Then
      expect({ badge: badge().textContent, tooltip: (await tooltip()).textContent }).toEqual({
        badge: '1',
        tooltip: '1 other Dojo is waiting for you',
      })
    })
  })

  describe('given the badge clicked', () => {
    it('should open the menu, as the switcher under it does', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await switcher('Rust')

      // When
      await user.click(badge())

      // Then
      expect(menuState(await menu()).dojos.map((dojo) => dojo.text)).toEqual([
        'Rust',
        'Go · Planning',
      ])
    })

    it('should close the menu it opened, as the switcher does', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await switcher('Rust')
      await user.click(badge())
      await menu()

      // When
      await user.click(badge())

      // Then
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dojos' })).toBeNull())
    })
  })

  describe("given no other Dojo on the learner's turn", () => {
    it('should show no badge', async () => {
      // Given
      renderAt(RUST, [rust('learner'), go('tutor'), python('tutor')])

      // When
      await switcher('Rust')

      // Then
      expect(within(screen.getByRole('navigation')).queryByRole('status')).toBeNull()
    })
  })

  describe("given another Dojo's tutor ends its turn", () => {
    it('should count it on the badge and mark it in the menu', async () => {
      // Given
      const { user, emit } = renderAt(GO, [rust(), go()])
      await user.click(await switcher('Go'))
      const before = {
        badge: within(screen.getByRole('navigation')).queryByRole('status'),
        rust: menuState(await menu()).dojos[0]?.turn,
      }

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // Then
      expect({
        before,
        badge: (await within(screen.getByRole('navigation')).findByRole('status')).textContent,
        rust: menuState(await menu()).dojos[0]?.turn,
      }).toEqual({ before: { badge: null, rust: 'tutor' }, badge: '1', rust: 'learner' })
    })
  })

  describe("given another Dojo's tutor publishes its lesson", () => {
    it('should show its new phase in the menu', async () => {
      // Given
      const { user, emit, setDojos } = renderAt(GO, [
        new Dojo({ ...rust(), phase: 'planning' }),
        go(),
      ])
      await user.click(await switcher('Go'))
      const before = menuState(await menu()).dojos[0]?.text
      setDojos([rust(), go()])

      // When
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })

      // Then
      await waitFor(() =>
        expect({
          before,
          after: menuState(screen.getByRole('dialog', { name: 'Dojos' })).dojos[0]?.text,
        }).toEqual({
          before: 'Rust · Planning',
          after: 'Rust · Studying',
        }),
      )
    })
  })

  describe("given another Dojo's list read in flight when its tutor's turn ends", () => {
    it('should keep the pushed turn over the older list', async () => {
      // Given
      const { user, emit, setDojos, holdDojoList } = renderAt(GO, [
        new Dojo({ ...rust(), phase: 'planning' }),
        go(),
      ])
      await switcher('Go')
      const release = holdDojoList()
      setDojos([rust('tutor'), go()])
      emit({ _tag: 'LessonPublished', dojoId: RUST, number: LessonNumber.make(1) })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // When
      await release()

      // Then
      await user.click(await switcher('Go'))
      await waitFor(() =>
        expect({
          rust: menuState(screen.getByRole('dialog', { name: 'Dojos' })).dojos[0],
          badge: within(screen.getByRole('navigation')).queryByRole('status')?.textContent,
        }).toEqual({
          rust: { text: 'Rust · Studying', turn: 'learner', current: false },
          badge: '1',
        }),
      )
    })
  })

  describe('given ⌘N', () => {
    it('should open the launcher', async () => {
      // Given
      const { user, router } = renderAt(GO, [rust(), go()])
      await switcher('Go')

      // When
      await user.keyboard('{Meta>}n{/Meta}')

      // Then
      await screen.findByText('What do you want to learn?')
      expect(router.state.location.pathname).toBe('/')
    })
  })

  describe('given ⌘ with the key that types N where the layout puts it', () => {
    it('should open the launcher, whatever key sits there on QWERTY', async () => {
      // Given
      const { router } = renderAt(GO, [rust(), go()])
      await switcher('Go')

      // When
      fireEvent.keyDown(window, { key: 'n', code: 'KeyB', metaKey: true })

      // Then
      await screen.findByText('What do you want to learn?')
      expect(router.state.location.pathname).toBe('/')
    })
  })

  describe("given text typed in a Dojo's composer, then ⌘N", () => {
    it('should keep the text for when the learner comes back', async () => {
      // Given
      const { user, router } = renderAt(GO, [rust(), go()])
      await focusedComposer()
      await user.keyboard('Para un servidor')
      await user.keyboard('{Meta>}n{/Meta}')
      await screen.findByText('What do you want to learn?')

      // When
      await act(() => router.navigate({ to: '/dojos/$dojoId/', params: { dojoId: GO } }))

      // Then
      await waitFor(() =>
        expect(screen.getByRole('textbox', { name: 'Message your tutor' }).textContent).toBe(
          'Para un servidor',
        ),
      )
    })
  })

  describe('given the menu open over the Settings panel', () => {
    it('should close only the menu on Esc', async () => {
      // Given
      const { user } = renderAt(GO, [rust(), go()])
      await user.click(await switcher('Go'))
      await user.click(within(await menu()).getByRole('button', { name: /Settings/ }))
      await screen.findByRole('region', { name: 'Claude' })
      await user.click(await switcher('Go'))
      await menu()

      // When
      await user.keyboard('{Escape}')

      // Then
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dojos' })).toBeNull())
      expect(screen.queryByRole('region', { name: 'Claude' })).not.toBeNull()
    })
  })

  describe('given New Dojo picked in the menu', () => {
    it('should open the launcher', async () => {
      // Given
      const { user, router } = renderAt(GO, [rust(), go()])
      await user.click(await switcher('Go'))

      // When
      await user.click(within(await menu()).getByRole('button', { name: /New Dojo/ }))

      // Then
      await screen.findByText('What do you want to learn?')
      expect(router.state.location.pathname).toBe('/')
    })
  })

  describe('given Settings picked in the menu', () => {
    it('should close the menu and open the Settings panel', async () => {
      // Given
      const { user } = renderAt(GO, [rust(), go()])
      await user.click(await switcher('Go'))

      // When
      await user.click(within(await menu()).getByRole('button', { name: /Settings/ }))

      // Then
      await screen.findByRole('region', { name: 'Claude' })
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Dojos' })).toBeNull())
    })
  })
})

describe('ChatToggle', () => {
  describe("given the chat hidden on the tutor's turn", () => {
    it('should say it is their turn once the tutor ends it, until the chat shows again', async () => {
      // Given
      const { user, emit } = renderAt(RUST, [rust('tutor')])
      await user.click(await screen.findByRole('button', { name: 'Hide chat' }))
      const working = showChatName()

      // When
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // Then
      await user.click(await screen.findByRole('button', { name: 'Your turn. Show chat' }))
      await user.click(screen.getByRole('button', { name: 'Hide chat' }))
      expect({ working, hiddenAgain: showChatName() }).toEqual({
        working: 'Show chat',
        hiddenAgain: 'Show chat',
      })
    })
  })

  describe("given the chat hidden on the learner's turn", () => {
    it('should not say whose turn it is, which they already know', async () => {
      // Given
      const { user } = renderAt(RUST, [rust('learner')])

      // When
      await user.click(await screen.findByRole('button', { name: 'Hide chat' }))

      // Then
      expect(showChatName()).toEqual('Show chat')
    })
  })

  describe('given Settings open over the hidden chat as the tutor ends its turn', () => {
    it('should say it is their turn once Settings closes', async () => {
      // Given
      const { user, emit } = renderAt(RUST, [rust('tutor')])
      await user.click(await screen.findByRole('button', { name: 'Hide chat' }))
      await user.click(await switcher('Rust'))
      await user.click(within(await menu()).getByRole('button', { name: /Settings/ }))
      await screen.findByRole('region', { name: 'Claude' })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // When
      await user.click(screen.getByRole('button', { name: 'Close' }))

      // Then
      await waitFor(() => expect(showChatName()).toEqual('Your turn. Show chat'))
    })
  })

  describe('given Settings open over the chat as the tutor ends its turn', () => {
    it('should say it is their turn if they hide the chat before closing Settings', async () => {
      // Given
      const { user, emit } = renderAt(RUST, [rust('tutor')])
      await user.click(await switcher('Rust'))
      await user.click(within(await menu()).getByRole('button', { name: /Settings/ }))
      await screen.findByRole('region', { name: 'Claude' })
      emit({ _tag: 'TurnChanged', dojoId: RUST, seq: Seq.make(3), turn: 'learner' })

      // When
      await user.keyboard('{Meta>}{Alt>}b{/Alt}{/Meta}')
      await user.click(screen.getByRole('button', { name: 'Close' }))

      // Then
      await waitFor(() => expect(showChatName()).toEqual('Your turn. Show chat'))
    })
  })

  describe('given the interview in the centre, the chat hidden from another Dojo', () => {
    it('should not say it is their turn on another view, after they saw the tutor end it', async () => {
      // Given
      const { user, emit, router } = renderAt(RUST, [
        rust(),
        new Dojo({ ...go('tutor'), missionSaved: false }),
      ])
      await user.click(await screen.findByRole('button', { name: 'Hide chat' }))
      await act(() => router.navigate({ to: '/dojos/$dojoId/', params: { dojoId: GO } }))
      await screen.findByText('Tutor is working')
      emit({ _tag: 'TurnChanged', dojoId: GO, seq: Seq.make(3), turn: 'learner' })
      await screen.findByText('Your turn')

      // When
      await act(() => router.navigate({ to: '/dojos/$dojoId/mission/', params: { dojoId: GO } }))

      // Then
      await waitFor(() => expect(showChatName()).toEqual('Show chat'))
    })
  })
})

describe('DojoArchive', () => {
  describe("given a Dojo's row hovered in the menu", () => {
    it('should show Archive in place of its phase', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      const before = rowState(row(await menu(), 'Go'))

      // When
      await user.hover(row(await menu(), 'Go'))

      // Then
      expect({ before, after: rowState(row(await menu(), 'Go')) }).toEqual({
        before: { text: 'Go · Planning', actions: [] },
        after: { text: 'Go', actions: ['Archive'] },
      })
    })
  })

  describe('given Archive clicked on a Dojo', () => {
    it('should take it out of the list and offer Undo in a toast', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await user.hover(row(await menu(), 'Go'))

      // When
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' }))

      // Then
      const shown = await findToast()
      await user.hover(within(shown).getByRole('button', { name: 'Undo' }))
      await waitFor(() => expect(tooltips()).toContain('Undo (⌘Z)'))
      expect({
        menu: menuState(await menu()),
        toast: textParts(shown),
      }).toEqual({
        menu: {
          dojos: [{ text: 'Rust', turn: null, current: true }],
          archived: { text: 'Archived 1', expanded: false },
          actions: ['New Dojo ⌘N', 'Settings ⌘,'],
        },
        toast: ['Go', 'Archived', 'Undo'],
      })
    })

    it('should hide the toast after 6 seconds', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await user.hover(row(await menu(), 'Go'))
      const archive = within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' })
      // user-event waits on timers the fake clock would hold, so the click goes in as an event.
      vi.useFakeTimers()
      fireEvent.click(archive)
      await act(() => vi.advanceTimersByTimeAsync(100))
      const shown = toast() !== null

      // When
      await act(() => vi.advanceTimersByTimeAsync(5000))
      const afterFive = toast() !== null
      await act(() => vi.advanceTimersByTimeAsync(1000))

      // Then
      expect({ shown, afterFive, afterSix: toast() !== null }).toEqual({
        shown: true,
        afterFive: true,
        afterSix: false,
      })
    })
  })

  describe('given Undo clicked on the toast', () => {
    it('should put the Dojo back in the list', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await user.hover(row(await menu(), 'Go'))
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' }))

      // When
      await user.click(within(await findToast()).getByRole('button', { name: 'Undo' }))

      // Then
      await waitFor(() =>
        expect({ toast: toast(), menu: screen.queryByRole('dialog', { name: 'Dojos' }) }).toEqual({
          toast: null,
          menu: null,
        }),
      )
      await user.click(await switcher('Rust'))
      await waitFor(async () =>
        expect(menuState(await menu()).dojos.map((dojo) => dojo.text)).toEqual([
          'Rust',
          'Go · Planning',
        ]),
      )
    })
  })

  describe('given ⌘Z while the toast shows', () => {
    it('should put the Dojo back in the list', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await user.hover(row(await menu(), 'Go'))
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' }))
      await findToast()

      // When
      await user.keyboard('{Meta>}z{/Meta}')

      // Then
      await waitFor(async () =>
        expect({
          toast: toast(),
          dojos: menuState(await menu()).dojos.map((dojo) => dojo.text),
        }).toEqual({ toast: null, dojos: ['Rust', 'Go · Planning'] }),
      )
    })
  })

  describe('given ⌘ with the key where Z sits on QWERTY but that types another letter', () => {
    it('should ignore it, leaving the Dojo archived', async () => {
      // Given
      const { user, dojosInMain } = renderAt(RUST, [rust(), go()])
      await archiveFromMenu(user, 'Rust', 'Go')
      await findToast()

      // When
      const notPrevented = fireEvent.keyDown(window, { key: 'w', code: 'KeyZ', metaKey: true })

      // Then
      await act(nextTick)
      expect({
        notPrevented,
        toast: toast() !== null,
        archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
      }).toEqual({
        notPrevented: true,
        toast: true,
        archived: [
          ['Rust', false],
          ['Go', true],
        ],
      })
    })
  })

  describe('given ⌘Z typed where the layout puts Z', () => {
    it('should put the Dojo back, whatever key sits there on QWERTY', async () => {
      // Given
      const { user, dojosInMain } = renderAt(RUST, [rust(), go()])
      await archiveFromMenu(user, 'Rust', 'Go')
      await findToast()

      // When
      fireEvent.keyDown(window, { key: 'z', code: 'KeyY', metaKey: true })

      // Then
      await waitFor(() =>
        expect({
          toast: toast(),
          archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
        }).toEqual({
          toast: null,
          archived: [
            ['Rust', false],
            ['Go', false],
          ],
        }),
      )
    })
  })

  describe("given the open Dojo archived, the next Dojo's composer taking the focus", () => {
    it('should undo on ⌘Z, back on the Dojo archived', async () => {
      // Given
      const { user, router } = renderAt(GO, [rust(), go()])
      await archiveFromMenu(user, 'Go', 'Go')
      await findToast()
      await switcher('Rust')
      await focusedComposer()

      // When
      await user.keyboard('{Meta>}z{/Meta}')

      // Then
      await switcher('Go')
      expect({ path: router.state.location.pathname, toast: toast() }).toEqual({
        path: `/dojos/${GO}/`,
        toast: null,
      })
    })

    it('should leave ⌘Z to the composer once the learner typed there', async () => {
      // Given
      const { user, dojosInMain } = renderAt(GO, [rust(), go()])
      await archiveFromMenu(user, 'Go', 'Go')
      await findToast()
      await switcher('Rust')
      await focusedComposer()
      await user.keyboard('Hola')

      // When
      await user.keyboard('{Meta>}z{/Meta}')

      // Then
      await act(nextTick)
      expect({
        toast: toast() !== null,
        archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
      }).toEqual({
        toast: true,
        archived: [
          ['Rust', false],
          ['Go', true],
        ],
      })
    })
  })

  describe('given Edit › Undo chosen in the app menu while the toast shows', () => {
    it('should put the Dojo back in the list', async () => {
      // Given
      const { user, emitApp, dojosInMain } = renderAt(RUST, [rust(), go()], { nativeMenu: true })
      await archiveFromMenu(user, 'Rust', 'Go')
      await findToast()

      // When
      emitApp({ _tag: 'UndoRequested' })

      // Then
      await waitFor(() =>
        expect({
          toast: toast(),
          archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
        }).toEqual({
          toast: null,
          archived: [
            ['Rust', false],
            ['Go', false],
          ],
        }),
      )
    })

    it('should ignore it once the learner typed in the composer', async () => {
      // Given
      const { user, emitApp, dojosInMain } = renderAt(GO, [rust(), go()], { nativeMenu: true })
      await archiveFromMenu(user, 'Go', 'Go')
      await findToast()
      await switcher('Rust')
      await focusedComposer()
      await user.keyboard('Hola')

      // When
      emitApp({ _tag: 'UndoRequested' })

      // Then
      await act(nextTick)
      expect({
        toast: toast() !== null,
        archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
      }).toEqual({
        toast: true,
        archived: [
          ['Rust', false],
          ['Go', true],
        ],
      })
    })
  })

  describe('given ⌘Z under the app menu, which sends Edit › Undo itself', () => {
    it('should leave the key to the menu, undoing nothing on it', async () => {
      // Given
      const { user, dojosInMain } = renderAt(RUST, [rust(), go()], { nativeMenu: true })
      await archiveFromMenu(user, 'Rust', 'Go')
      await findToast()

      // When
      const notPrevented = fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', metaKey: true })

      // Then
      await act(nextTick)
      expect({
        notPrevented,
        toast: toast() !== null,
        archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
      }).toEqual({
        notPrevented: true,
        toast: true,
        archived: [
          ['Rust', false],
          ['Go', true],
        ],
      })
    })
  })

  describe('given ⌘Z once the toast is gone', () => {
    it('should ignore it, leaving the Dojo archived', async () => {
      // Given
      const { user, dojosInMain } = renderAt(RUST, [rust(), go()])
      await user.click(await switcher('Rust'))
      await user.hover(row(await menu(), 'Go'))
      const archive = within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' })
      vi.useFakeTimers()
      fireEvent.click(archive)
      await act(() => vi.advanceTimersByTimeAsync(6100))

      // When
      fireEvent.keyDown(window, { key: 'z', code: 'KeyZ', metaKey: true })
      await act(() => vi.advanceTimersByTimeAsync(100))

      // Then
      expect({
        dojos: menuState(screen.getByRole('dialog', { name: 'Dojos' })).dojos.map(
          (dojo) => dojo.text,
        ),
        archived: dojosInMain().map((dojo) => [dojo.name, dojo.archived]),
      }).toEqual({
        dojos: ['Rust'],
        archived: [
          ['Rust', false],
          ['Go', true],
        ],
      })
    })
  })

  describe('given an archived Dojo', () => {
    it('should show Restore on hover, which moves it back to the active list', async () => {
      // Given
      const { user } = renderAt(RUST, [rust(), new Dojo({ ...go(), archived: true })])
      await user.click(await switcher('Rust'))
      await user.click(within(await menu()).getByRole('button', { name: /Archived/ }))
      await user.hover(row(await menu(), 'Go'))
      const hovered = rowState(row(await menu(), 'Go'))

      // When
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Restore' }))

      // Then
      await waitFor(async () =>
        expect({ hovered, menu: menuState(await menu()) }).toEqual({
          hovered: { text: 'Go', actions: ['Restore'] },
          menu: {
            dojos: [
              { text: 'Rust', turn: null, current: true },
              { text: 'Go · Planning', turn: 'learner', current: false },
            ],
            archived: { text: 'Archived 0', expanded: true },
            actions: ['New Dojo ⌘N', 'Settings ⌘,'],
          },
        }),
      )
    })
  })

  describe('given the open Dojo archived', () => {
    it('should open the newest active Dojo', async () => {
      // Given
      const { user, router } = renderAt(GO, [rust(), go(), python()])
      await user.click(await switcher('Go'))
      await user.hover(row(await menu(), 'Go'))

      // When
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' }))

      // Then
      await switcher('Rust')
      expect(router.state.location.pathname).toBe(`/dojos/${RUST}/`)
    })

    it('should open the launcher when no active Dojo is left', async () => {
      // Given
      const { user, router } = renderAt(GO, [go(), new Dojo({ ...rust(), archived: true })])
      await user.click(await switcher('Go'))
      await user.hover(row(await menu(), 'Go'))

      // When
      await user.click(within(row(await menu(), 'Go')).getByRole('button', { name: 'Archive' }))

      // Then
      await screen.findByText('What do you want to learn?')
      expect({
        path: router.state.location.pathname,
        toast: textParts(await findToast()),
      }).toEqual({ path: '/', toast: ['Go', 'Archived', 'Undo'] })
    })
  })
})

function renderAt(
  dojoId: DojoId,
  dojos: ReadonlyArray<Dojo>,
  options: { readonly nativeMenu?: boolean } = {},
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
        Ref.set(store.connection, new Connection({ inUse: 'claude-code', hasApiKey: false })),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos)),
      InMemorySessionRepository.InMemorySessionStore.use((store) =>
        Ref.set(
          store.transcripts,
          new Map(
            dojos.map((dojo) => [
              dojo.id,
              new Transcript({ seq: Seq.make(2), turn: dojo.turn, items: [], queued: [] }),
            ]),
          ),
        ),
      ),
    ]),
  )
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [`/dojos/${dojoId}/`] }),
    trailingSlash: 'always',
    context: { runtime, queryClient, nativeMenu: options.nativeMenu ?? false },
  })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  const events = runtime.runSync(InMemoryServerEventRepository.InMemoryServerEventStore)
  return {
    user,
    router,
    dojosInMain: () =>
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.get(store.dojos)),
      ),
    emit: (event: Api.DojoEventDto) => act(() => events.emit('dojo', event)),
    emitApp: (event: unknown) => act(() => events.emit('app', event)),
    // Main lists the Dojos as they are now; the page learns of it only from a pushed event.
    setDojos: (next: ReadonlyArray<Dojo>) =>
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, next)),
      ),
    // Holds every list asked from now on, each answering with the Dojos as they were when asked,
    // until the returned release.
    holdDojoList: () => {
      const gate = runtime.runSync(Deferred.make<void>())
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.listGate, gate)),
      )
      return () =>
        act(async () => {
          runtime.runSync(
            Effect.all([
              InMemoryDojoRepository.InMemoryDojoStore.use((store) =>
                Ref.set(store.listGate, null),
              ),
              Deferred.succeed(gate, undefined),
            ]),
          )
          await nextTick()
        })
    },
  }
}

// The switcher is the sidebar's button named after the open Dojo.
async function switcher(name: string) {
  return within(await screen.findByRole('navigation')).findByRole('button', {
    name: new RegExp(`^${name}\\b`),
  })
}

// Archives `name` from the menu of the switcher named `open`.
async function archiveFromMenu(user: UserEvent, open: string, name: string) {
  await user.click(await switcher(open))
  await user.hover(row(await menu(), name))
  await user.click(within(row(await menu(), name)).getByRole('button', { name: 'Archive' }))
}

async function focusedComposer() {
  const composer = await screen.findByRole('textbox', { name: 'Message your tutor' })
  await waitFor(() => expect(document.activeElement).toBe(composer))
  return composer
}

function menu() {
  return screen.findByRole('dialog', { name: 'Dojos' })
}

// Its tooltip and its name are one text, which is all a screen reader gets of its dot.
function showChatName() {
  return screen.queryByRole('button', { name: /Show chat$/ })?.getAttribute('aria-label') ?? null
}

function badge() {
  return within(screen.getByRole('navigation')).getByRole('status')
}

// Base UI gives a tooltip no role, so it is found by the slot its content carries.
function tooltip() {
  return waitFor(() => {
    const content = document.querySelector<HTMLElement>('[data-slot="tooltip-content"]')
    expect(content).not.toBeNull()
    return content as HTMLElement
  })
}

// Each Dojo row as its name and phase, the turn its marker shows and whether it is the open one;
// then the Archived group and the actions, each read as the words the eye sees.
function menuState(menu: HTMLElement) {
  const [active] = within(menu).getAllByRole('list')
  const archived = within(menu).getByRole('button', { name: /Archived/ })
  return {
    dojos: within(active as HTMLElement)
      .getAllByRole('link')
      .map((row) => ({
        text: [...row.children]
          .filter((part) => part.getAttribute('aria-hidden') !== 'true')
          .map((part) => part.textContent)
          .join(' · '),
        turn: row.querySelector<HTMLElement>("[data-slot='turn-marker']")?.dataset.turn ?? null,
        current: row.getAttribute('aria-current') === 'page',
      })),
    archived: {
      text: words(archived),
      expanded: archived.getAttribute('aria-expanded') === 'true',
    },
    // A row's own action shows only while it is hovered.
    actions: within(menu)
      .getAllByRole('button')
      .filter((button) => button !== archived && button.closest('li') === null)
      .map(words),
  }
}

// The row of the menu's Dojo with this name, active or archived.
function row(menu: HTMLElement, name: string) {
  const found = within(menu)
    .getAllByRole('listitem')
    .find((item) => within(item).queryByText(name, { exact: true }) !== null)
  expect(found).toBeDefined()
  return found as HTMLElement
}

// What a row shows, as the words the eye sees, and the actions it offers.
function rowState(row: HTMLElement) {
  const content = row.querySelector('a') ?? row
  return {
    text: [...content.children]
      .filter((part) => part.getAttribute('aria-hidden') !== 'true')
      .filter((part) => part.tagName !== 'BUTTON' && part.querySelector('button') === null)
      .map((part) => part.textContent)
      .join(' · '),
    actions: within(row)
      .queryAllByRole('button')
      .map((button) => button.getAttribute('aria-label') ?? words(button)),
  }
}

// The toast sits outside the sidebar, whose badge is a status too.
function toast() {
  return screen.queryAllByRole('status').find((status) => status.closest('nav') === null) ?? null
}

function findToast() {
  return waitFor(() => {
    const found = toast()
    expect(found).not.toBeNull()
    return found as HTMLElement
  })
}

function tooltips() {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="tooltip-content"]')].map(
    (content) => content.textContent,
  )
}

// Each piece of text the element shows, in order.
function textParts(element: HTMLElement) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  const parts: Array<string> = []
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const text = node.textContent?.trim() ?? ''
    if (text !== '') parts.push(text)
  }
  return parts
}

function words(element: HTMLElement) {
  return [...element.childNodes]
    .map((node) => node.textContent ?? '')
    .filter((text) => text !== '')
    .join(' ')
}

function nextTick() {
  return new Promise<void>((resolve) => setTimeout(resolve, 0))
}
