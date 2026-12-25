import type * as Api from '@dojo/api-schema'
import { DojoId, LessonNumber, ModelId, Seq } from '@dojo/api-schema'
import { onlineManager } from '@tanstack/react-query'
import { createMemoryHistory, createRouter, RouterProvider } from '@tanstack/react-router'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as ManagedRuntime from 'effect/ManagedRuntime'
import * as Ref from 'effect/Ref'
import { afterEach, describe, expect, it } from 'vitest'

import { createQueryClient } from '@/application/contexts/app/query-client.context'
import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { Connection } from '@/domain/entities/connection.entity'
import { Dojo } from '@/domain/entities/dojo.entity'
import { Model } from '@/domain/entities/model.entity'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryExternalLinkRepository from '@/infrastructure/repositories/external-link/in-memory-external-link.repository'
import * as InMemoryFilesRepository from '@/infrastructure/repositories/files/in-memory-files.repository'
import * as InMemoryLessonRepository from '@/infrastructure/repositories/lesson/in-memory-lesson.repository'
import * as InMemoryServerEventRepository from '@/infrastructure/repositories/server-event/in-memory-server-event.repository'
import * as InMemorySessionRepository from '@/infrastructure/repositories/session/in-memory-session.repository'
import { routeTree } from '@/routeTree.gen'

const systemMatchMedia = window.matchMedia

const A = new Dojo({
  id: DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f'),
  name: 'A',
  phase: 'planning',
  turn: 'learner',
})

const B = new Dojo({
  id: DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d'),
  name: 'B',
  phase: 'planning',
  turn: 'learner',
})

const MODELS = [
  new Model({
    id: ModelId.make('sonnet'),
    name: 'Sonnet 5.5',
    description: 'Balanced',
    efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
  }),
  new Model({
    id: ModelId.make('haiku'),
    name: 'Haiku 5.5',
    description: 'Fastest',
    efforts: [],
  }),
]

afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  window.matchMedia = systemMatchMedia
  document.documentElement.className = ''
})

describe('LauncherPage', () => {
  describe('given the app opens at /', () => {
    it('should show the sidebar and the launcher, with no chat', async () => {
      // Given
      renderAt('/')

      // When
      await screen.findByRole('heading', { name: 'What do you want to learn?' })

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      })
    })

    it('should hide the sidebar on ⌘B', async () => {
      // Given
      const { user } = await renderAt('/')

      // When
      await user.keyboard('{Meta>}b{/Meta}')

      // Then
      expect(screenState()).toEqual({
        navigation: false,
        showSidebar: true,
        chat: false,
        showChat: false,
      })
    })

    it('should show the sidebar again on a second ⌘B', async () => {
      // Given
      const { user } = await renderAt('/')
      await user.keyboard('{Meta>}b{/Meta}')

      // When
      await user.keyboard('{Meta>}b{/Meta}')

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      })
    })

    it('should hide the sidebar on ⌘ with the key that types b where the layout puts it', async () => {
      // Given
      await renderAt('/')

      // When
      fireEvent.keyDown(window, { key: 'b', code: 'KeyN', metaKey: true })

      // Then
      await waitFor(() =>
        expect(screenState()).toEqual({
          navigation: false,
          showSidebar: true,
          chat: false,
          showChat: false,
        }),
      )
    })

    it('should ignore ⌘ with the key where B sits on QWERTY but that types another letter', async () => {
      // Given
      await renderAt('/')

      // When
      const notPrevented = fireEvent.keyDown(window, { key: 'x', code: 'KeyB', metaKey: true })

      // Then
      expect({ notPrevented, screen: screenState() }).toEqual({
        notPrevented: true,
        screen: { navigation: true, showSidebar: false, chat: false, showChat: false },
      })
    })

    it('should ignore ⌃⌘B', async () => {
      // Given
      const { user } = await renderAt('/')

      // When
      await user.keyboard('{Control>}{Meta>}b{/Meta}{/Control}')

      // Then
      expect(screenState()).toEqual({
        navigation: true,
        showSidebar: false,
        chat: false,
        showChat: false,
      })
    })
  })

  describe('given the system in dark mode', () => {
    it('should load dark', async () => {
      // Given
      fakeColorScheme('dark')

      // When
      await renderAt('/')

      // Then
      expect(document.documentElement.classList.contains('dark')).toEqual(true)
    })

    it('should turn light when the system does', async () => {
      // Given
      const system = fakeColorScheme('dark')
      await renderAt('/')
      const before = document.documentElement.classList.contains('dark')

      // When
      system.change('light')

      // Then
      expect({ before, after: document.documentElement.classList.contains('dark') }).toEqual({
        before: true,
        after: false,
      })
    })
  })

  describe('given no connection in use', () => {
    it('should lock the launcher beside the first-run panel', async () => {
      // Given
      await renderAt('/', { connection: { inUse: null, hasApiKey: false } })

      // When
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // Then
      expect({ launcher: launcherState(), panel: panelState(panel) }).toEqual({
        launcher: { disabled: true, placeholder: 'Connect Claude first', chip: 'No model yet' },
        panel: {
          intro: 'Your tutor runs on Claude. Choose how it signs in.',
          radios: [
            { name: 'Claude Code login', checked: false },
            { name: 'API key', checked: false },
          ],
          continue: { disabled: true },
          close: false,
        },
      })
    })

    it('should ignore Esc', async () => {
      // Given
      const { user } = await renderAt('/', { connection: { inUse: null, hasApiKey: false } })
      await screen.findByRole('region', { name: 'Connect Claude' })

      // When
      await user.keyboard('{Escape}')

      // Then
      expect(settingsRegions()).toEqual(['Connect Claude'])
    })

    it('should ask for a key before checking it', async () => {
      // Given
      const { user } = await renderAt('/', { connection: { inUse: null, hasApiKey: false } })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // Then
      const link = within(panel).getByRole('link', { name: /Get a key in the Anthropic Console/ })
      expect({
        checkKey: {
          disabled: within(panel)
            .getByRole('button', { name: 'Check key' })
            .hasAttribute('disabled'),
        },
        link: { href: link.getAttribute('href'), target: link.getAttribute('target') },
      }).toEqual({
        checkKey: { disabled: true },
        link: { href: 'https://console.anthropic.com/settings/keys', target: '_blank' },
      })
    })

    it('should enable Continue once the key works, keeping the launcher locked', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // When
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-good')
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))

      // Then
      await within(panel).findByText('The key works. Saved encrypted on this Mac.')
      expect({
        messages: panelMessages(panel),
        continue: panelState(panel).continue,
        launcher: launcherState().disabled,
      }).toEqual({
        messages: ['The key works. Saved encrypted on this Mac.'],
        continue: { disabled: false },
        launcher: true,
      })
    })

    it('should unlock the launcher on Continue', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-good')
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))
      await within(panel).findByText('The key works. Saved encrypted on this Mac.')

      // When
      await user.click(within(panel).getByRole('button', { name: 'Continue' }))

      // Then
      expect({ regions: settingsRegions(), launcher: launcherState() }).toEqual({
        regions: [],
        launcher: { disabled: false, placeholder: 'A topic, a skill or a question', chip: null },
      })
    })

    it('should fail a key that does not work, keeping Continue disabled', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // When
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-bad')
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))

      // Then
      await within(panel).findByText("The key didn't work. Check it and try again.")
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: ["The key didn't work. Check it and try again."],
        continue: { disabled: true },
      })
    })

    it('should find the Claude Code login and enable Continue, keeping the launcher locked', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect({
        messages: panelMessages(panel),
        continue: panelState(panel).continue,
        launcher: launcherState().disabled,
      }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
        launcher: true,
      })
    })

    it('should unlock the launcher on Continue with the Claude Code login', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))
      await within(panel).findByText(FOUND_LOGIN)

      // When
      await user.click(within(panel).getByRole('button', { name: 'Continue' }))

      // Then
      expect({ regions: settingsRegions(), launcher: launcherState() }).toEqual({
        regions: [],
        launcher: { disabled: false, placeholder: 'A topic, a skill or a question', chip: null },
      })
    })

    it('should say how to sign in when there is no Claude Code login, keeping Continue disabled', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: false,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByRole('button', { name: 'Check again' })
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [NO_LOGIN],
        continue: { disabled: true },
      })
    })

    it('should find the Claude Code login on Check again once the learner signs in', async () => {
      // Given
      const { user, setClaudeCodeLogin } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: false,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))
      const checkAgain = await within(panel).findByRole('button', { name: 'Check again' })
      setClaudeCodeLogin(true)

      // When
      await user.click(checkAgain)

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
      })
    })

    it('should keep the Claude Code login out of reach while a key is checked', async () => {
      // Given
      const { user, holdAnswers, releaseAnswers, storedConnection } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-good')
      holdAnswers()
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))
      releaseAnswers()

      // Then
      await within(panel).findByText('The key works. Saved encrypted on this Mac.')
      expect({
        messages: panelMessages(panel),
        radios: panelState(panel).radios,
        continue: panelState(panel).continue,
        inUse: storedConnection().inUse,
      }).toEqual({
        messages: ['The key works. Saved encrypted on this Mac.'],
        radios: [
          { name: 'Claude Code login', checked: false },
          { name: 'API key', checked: true },
        ],
        continue: { disabled: false },
        inUse: 'api-key',
      })
    })

    it('should keep the API key out of reach while looking for the Claude Code login', async () => {
      // Given
      const { user, holdAnswers, releaseAnswers, storedConnection } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      holdAnswers()
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // When
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))
      releaseAnswers()

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect({
        messages: panelMessages(panel),
        radios: panelState(panel).radios,
        continue: panelState(panel).continue,
        inUse: storedConnection().inUse,
      }).toEqual({
        messages: [FOUND_LOGIN],
        radios: [
          { name: 'Claude Code login', checked: true },
          { name: 'API key', checked: false },
        ],
        continue: { disabled: false },
        inUse: 'claude-code',
      })
    })
  })

  describe('given the system reports no network', () => {
    it('should still find the Claude Code login, since main answers over local IPC', async () => {
      // Given
      onlineManager.setOnline(false)
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect({ messages: panelMessages(panel), continue: panelState(panel).continue }).toEqual({
        messages: [FOUND_LOGIN],
        continue: { disabled: false },
      })
    })
  })

  describe.each([
    {
      claudeCode: { status: 'missing', installed: null },
      says: [
        'Dojo needs Claude Code',
        "Dojo can't find it on this Mac. Both a Claude Code login and an API key need it. To install it, open Terminal and run:",
        'curl -fsSL https://claude.ai/install.sh | bash',
        'If you already have it, this adds a copy where Dojo looks. Other ways to install it',
      ],
      docs: ['https://code.claude.com/docs/en/setup#install-claude-code'],
    },
    {
      claudeCode: { status: 'outdated', installed: '2.0.14' },
      says: [
        'Your Claude Code is too old for Dojo',
        'This Mac has version 2.0.14, and Dojo needs 2.1.100 or later. To update it, open Terminal and run:',
        'claude update',
        "Homebrew and the stable channel run about a week behind. If it's still too old, this adds the latest version where Dojo looks and keeps it on the latest channel:",
        'curl -fsSL https://claude.ai/install.sh | bash -s latest',
        'More about updating',
      ],
      docs: ['https://code.claude.com/docs/en/setup#update-claude-code'],
    },
    {
      claudeCode: { status: 'too-new', installed: '3.0.0' },
      says: [
        'Your Claude Code is too new for this Dojo',
        'This Mac has version 3.0.0, and this Dojo was made for version 2. Update Dojo, then check again.',
      ],
      docs: [],
    },
  ] as const)(
    'given no connection in use and a $claudeCode.status Claude Code',
    ({ claudeCode, says, docs }) => {
      it('should say what to do about it, with both methods and Continue out of reach', async () => {
        // Given
        await renderAt('/', { connection: { inUse: null, hasApiKey: false }, claudeCode })

        // When
        const notice = await findNotice()

        // Then
        const panel = screen.getByRole('region', { name: 'Connect Claude' })
        expect({
          inPanel: panel.contains(notice),
          ...noticeState(notice),
          radios: within(panel)
            .getAllByRole('radio')
            .map((radio) => radio.getAttribute('aria-disabled')),
          continue: panelState(panel).continue,
        }).toEqual({
          inPanel: true,
          says,
          docs,
          checkAgain: { disabled: false },
          radios: ['true', 'true'],
          continue: { disabled: true },
        })
      })
    },
  )

  describe('given no connection in use and no Claude Code', () => {
    it('should keep saying so on Check again until it is installed', async () => {
      // Given
      const { user } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCode: MISSING,
      })
      const checkAgain = within(await findNotice()).getByRole('button', { name: 'Check again' })

      // When
      await user.click(checkAgain)

      // Then
      await waitFor(() => expect(checkAgain.hasAttribute('disabled')).toEqual(false))
      expect(notices().length).toEqual(1)
    })

    it('should let the learner connect once Check again finds it', async () => {
      // Given
      const { user, setClaudeCode } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCode: MISSING,
        claudeCodeLogin: true,
      })
      const checkAgain = within(await findNotice()).getByRole('button', { name: 'Check again' })
      setClaudeCode(READY)

      // When
      await user.click(checkAgain)
      await waitFor(() => expect(notices()).toEqual([]))
      const panel = screen.getByRole('region', { name: 'Connect Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect(panelState(panel).continue).toEqual({ disabled: false })
    })
  })

  describe('given no connection in use and a Claude Code removed once the panel is open', () => {
    it('should say so when the learner chooses its login', async () => {
      // Given
      const { user, setClaudeCode } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      setClaudeCode(MISSING)

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      const notice = await findNotice()
      expect({ headline: noticeState(notice).says[0], messages: panelMessages(panel) }).toEqual({
        headline: 'Dojo needs Claude Code',
        messages: [],
      })
    })

    it('should let the learner check that login again once it is back', async () => {
      // Given
      const { user, setClaudeCode } = await renderAt('/', {
        connection: { inUse: null, hasApiKey: false },
        claudeCodeLogin: true,
      })
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })
      setClaudeCode(MISSING)
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))
      const notice = await findNotice()
      setClaudeCode(READY)
      await user.click(within(notice).getByRole('button', { name: 'Check again' }))
      await waitFor(() => expect(notices()).toEqual([]))

      // When
      await user.click(within(panel).getByRole('button', { name: 'Check again' }))

      // Then
      await within(panel).findByText(FOUND_LOGIN)
      expect(panelState(panel).continue).toEqual({ disabled: false })
    })
  })

  describe.each([
    { inUse: 'claude-code', hasApiKey: false },
    { inUse: 'api-key', hasApiKey: true },
  ] as const)('given $inUse in use and no Claude Code', (connection) => {
    it('should lock the launcher and say so above it', async () => {
      // Given
      await renderAt('/', { connection, claudeCode: MISSING })

      // When
      const notice = await findNotice()

      // Then
      expect({
        headline: noticeState(notice).says[0],
        regions: settingsRegions(),
        launcher: launcherState(),
      }).toEqual({
        headline: 'Dojo needs Claude Code',
        regions: [],
        launcher: {
          disabled: true,
          placeholder: 'Get Claude Code ready first',
          chip: 'No model yet',
        },
      })
    })

    it('should unlock the launcher and list the models once Check again finds it', async () => {
      // Given
      const { user, setClaudeCode } = await renderAt('/', {
        connection,
        claudeCode: MISSING,
        models: MODELS,
      })
      const checkAgain = within(await findNotice()).getByRole('button', { name: 'Check again' })
      setClaudeCode(READY)

      // When
      await user.click(checkAgain)

      // Then
      await screen.findByRole('button', { name: 'Sonnet 5.5' })
      expect({ notices: notices().length, launcher: launcherState() }).toEqual({
        notices: 0,
        launcher: { disabled: false, placeholder: 'A topic, a skill or a question', chip: null },
      })
    })

    it('should say so only in Settings while that is open', async () => {
      // Given
      const { emit } = await renderAt('/', { connection, claudeCode: MISSING })
      await findNotice()

      // When
      emit({ _tag: 'SettingsToggleRequested' })

      // Then
      const panel = await screen.findByRole('region', { name: 'Claude' })
      expect({
        inPanel: notices().map((notice) => panel.contains(notice)),
        keyField: within(panel).queryByPlaceholderText('sk-ant-…'),
      }).toEqual({ inPanel: [true], keyField: null })
    })
  })

  describe('given a Claude Code removed once the launcher is open', () => {
    it('should say so when the learner starts a Dojo, keeping the topic', async () => {
      // Given
      const { user, setClaudeCode } = await renderUnlocked({ dojosFailing: true })
      setClaudeCode(MISSING)

      // When
      await user.type(launcherBox(), 'Rust para firmware{Enter}')

      // Then
      const notice = await findNotice()
      expect({
        headline: noticeState(notice).says[0],
        genericError: screen.queryByRole('alert')?.textContent ?? null,
        topic: (launcherBox() as HTMLTextAreaElement).value,
      }).toEqual({
        headline: 'Dojo needs Claude Code',
        genericError: null,
        topic: 'Rust para firmware',
      })
    })
  })

  describe('given a stored connection Dojo cannot read', () => {
    it('should lock the launcher beside the first-run panel', async () => {
      // Given
      await renderAt('/', { connectionUnreadable: true })

      // When
      const panel = await screen.findByRole('region', { name: 'Connect Claude' })

      // Then
      expect({ launcher: launcherState(), panel: panelState(panel) }).toEqual({
        launcher: { disabled: true, placeholder: 'Connect Claude first', chip: 'No model yet' },
        panel: {
          intro: 'Your tutor runs on Claude. Choose how it signs in.',
          radios: [
            { name: 'Claude Code login', checked: false },
            { name: 'API key', checked: false },
          ],
          continue: { disabled: true },
          close: false,
        },
      })
    })
  })

  describe('given the Claude Code login in use', () => {
    it('should switch to a key that works', async () => {
      // Given
      const { user, emit } = await renderAt('/', {
        connection: { inUse: 'claude-code', hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
      })
      emit({ _tag: 'SettingsToggleRequested' })
      const panel = await screen.findByRole('region', { name: 'Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // When
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-good')
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))

      // Then
      await within(panel).findByText(SWITCHED_TO_API_KEY)
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: 'Claude Code login', checked: false },
          { name: 'API key In use', checked: true },
        ],
        messages: ['The key works. Saved encrypted on this Mac.', SWITCHED_TO_API_KEY],
      })
    })

    it('should stay on the login when the key does not work', async () => {
      // Given
      const { user, emit } = await renderAt('/', {
        connection: { inUse: 'claude-code', hasApiKey: false },
        workingApiKeys: ['sk-ant-good'],
      })
      emit({ _tag: 'SettingsToggleRequested' })
      const panel = await screen.findByRole('region', { name: 'Claude' })
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // When
      await user.type(within(panel).getByPlaceholderText('sk-ant-…'), 'sk-ant-bad')
      await user.click(within(panel).getByRole('button', { name: 'Check key' }))

      // Then
      await within(panel).findByText("The key didn't work. Check it and try again.")
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: 'Claude Code login In use', checked: false },
          { name: 'API key', checked: true },
        ],
        messages: ["The key didn't work. Check it and try again."],
      })
    })
  })

  describe('given the Claude Code login in use and a key stored', () => {
    it('should re-check the stored key and switch to it when API key is chosen', async () => {
      // Given
      const { user, emit } = await renderAt('/', {
        connection: { inUse: 'claude-code', hasApiKey: true },
      })
      emit({ _tag: 'SettingsToggleRequested' })
      const panel = await screen.findByRole('region', { name: 'Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'API key' }))

      // Then
      await within(panel).findByText(SWITCHED_TO_API_KEY)
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: 'Claude Code login', checked: false },
          { name: 'API key In use', checked: true },
        ],
        messages: ['The key works. Saved encrypted on this Mac.', SWITCHED_TO_API_KEY],
      })
    })
  })

  describe('given the API key in use', () => {
    it('should switch to the Claude Code login once it is found', async () => {
      // Given
      const { user, emit } = await renderAt('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        claudeCodeLogin: true,
      })
      emit({ _tag: 'SettingsToggleRequested' })
      const panel = await screen.findByRole('region', { name: 'Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByText(SWITCHED_TO_LOGIN)
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: 'Claude Code login In use', checked: true },
          { name: 'API key', checked: false },
        ],
        messages: [FOUND_LOGIN, SWITCHED_TO_LOGIN],
      })
    })

    it('should stay on the API key when there is no Claude Code login', async () => {
      // Given
      const { user, emit } = await renderAt('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        claudeCodeLogin: false,
      })
      emit({ _tag: 'SettingsToggleRequested' })
      const panel = await screen.findByRole('region', { name: 'Claude' })

      // When
      await user.click(within(panel).getByRole('radio', { name: 'Claude Code login' }))

      // Then
      await within(panel).findByRole('button', { name: 'Check again' })
      expect({ radios: panelState(panel).radios, messages: panelMessages(panel) }).toEqual({
        radios: [
          { name: 'Claude Code login', checked: true },
          { name: 'API key In use', checked: false },
        ],
        messages: [NO_LOGIN],
      })
    })

    it('should open the launcher with Settings closed', async () => {
      // Given
      await renderAt('/', { connection: { inUse: 'api-key', hasApiKey: true } })

      // When
      await screen.findByPlaceholderText('A topic, a skill or a question')

      // Then
      expect({ launcher: launcherState(), regions: settingsRegions() }).toEqual({
        launcher: { disabled: false, placeholder: 'A topic, a skill or a question', chip: null },
        regions: [],
      })
    })

    it('should open Settings from the app menu, with the API key in use', async () => {
      // Given
      const { emit } = await renderUnlocked()

      // When
      emit({ _tag: 'SettingsToggleRequested' })

      // Then
      const panel = await screen.findByRole('region', { name: 'Claude' })
      expect(panelState(panel)).toEqual({
        intro: 'How your tutor signs in to Claude.',
        radios: [
          { name: 'Claude Code login', checked: false },
          { name: 'API key In use', checked: true },
        ],
        continue: null,
        close: true,
      })
    })

    it('should close Settings from the app menu', async () => {
      // Given
      const { emit } = await renderUnlocked()
      emit({ _tag: 'SettingsToggleRequested' })
      await screen.findByRole('region', { name: 'Claude' })

      // When
      emit({ _tag: 'SettingsToggleRequested' })

      // Then
      expect(settingsRegions()).toEqual([])
    })

    it('should close Settings on Esc', async () => {
      // Given
      const { user, emit } = await renderUnlocked()
      emit({ _tag: 'SettingsToggleRequested' })
      await screen.findByRole('region', { name: 'Claude' })

      // When
      await user.keyboard('{Escape}')

      // Then
      expect(settingsRegions()).toEqual([])
    })

    it('should close Settings from its close button', async () => {
      // Given
      const { user, emit } = await renderUnlocked()
      emit({ _tag: 'SettingsToggleRequested' })
      await screen.findByRole('region', { name: 'Claude' })

      // When
      await user.click(screen.getByRole('button', { name: 'Close' }))

      // Then
      expect(settingsRegions()).toEqual([])
    })

    it('should ignore an app event it does not know', async () => {
      // Given
      const { emit } = await renderUnlocked()

      // When
      emit({ _tag: 'SomethingElse' })

      // Then
      expect(settingsRegions()).toEqual([])
    })
  })

  describe('given no Dojos', () => {
    it('should invite the first one in the sidebar and above the launcher', async () => {
      // Given
      await renderUnlocked()

      // When
      const sidebar = screen.getByRole('navigation')

      // Then
      expect({
        card: ['New Dojo', 'No Dojos yet', 'Pick a topic to start', '⌘N'].filter(
          (text) => within(sidebar).queryByText(text) !== null,
        ),
        intro: screen.queryByText('Each Dojo is one topic you learn with a tutor.') !== null,
        subText:
          screen.queryByText(
            'Say it in your own words, in any language. Your tutor starts by asking what you want it for.',
          ) !== null,
      }).toEqual({
        card: ['New Dojo', 'No Dojos yet', 'Pick a topic to start', '⌘N'],
        intro: true,
        subText: true,
      })
    })

    it('should start the Dojo on ↵ and open its interview', async () => {
      // Given
      const { user, router, storedDojos } = await renderUnlocked()
      await user.type(launcherBox(), 'Rust')

      // When
      await user.keyboard('{Enter}')

      // Then
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      const [created] = storedDojos()
      expect({
        path: router.state.location.pathname,
        chat: screen.queryByRole('complementary') !== null,
        switcher: switcherTexts('R', 'Rust'),
      }).toEqual({
        path: `/dojos/${created?.id}/`,
        chat: false,
        switcher: ['R', 'Rust'],
      })
    })

    it('should add a new line on ⇧↵ instead of starting', async () => {
      // Given
      const { user, router, storedDojos } = await renderUnlocked()
      await user.type(launcherBox(), 'Rust')

      // When
      await user.keyboard('{Shift>}{Enter}{/Shift}firmware')

      // Then
      expect({
        value: (launcherBox() as HTMLTextAreaElement).value,
        path: router.state.location.pathname,
        dojos: storedDojos(),
      }).toEqual({ value: 'Rust\nfirmware', path: '/', dojos: [] })
    })

    it('should keep Start disabled while the box is empty', async () => {
      // Given
      const { user } = await renderUnlocked()
      await user.type(launcherBox(), '   ')

      // When
      const start = screen.getByRole('button', { name: 'Start' })

      // Then
      expect(start.hasAttribute('disabled')).toEqual(true)
    })

    it('should name ↵ in the Start tooltip', async () => {
      // Given
      const { user } = await renderUnlocked()
      await user.type(launcherBox(), 'Rust')

      // When
      await user.hover(screen.getByRole('button', { name: 'Start' }))

      // Then
      const kbd = await screen.findByText('↵', { selector: 'kbd' })
      expect(kbd.parentElement?.textContent).toEqual('Start↵')
    })

    it('should start the Dojo from the Start button', async () => {
      // Given
      const { user, router, storedDojos } = await renderUnlocked()
      await user.type(launcherBox(), 'Rust')

      // When
      await user.click(screen.getByRole('button', { name: 'Start' }))

      // Then
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      expect(router.state.location.pathname).toEqual(`/dojos/${storedDojos()[0]?.id}/`)
    })
  })

  describe('given a connection and the models Claude offers', () => {
    it('should show the first model on the chip, at Default effort', async () => {
      // Given
      await renderAt('/', {
        connection: { inUse: 'claude-code', hasApiKey: false },
        models: MODELS,
      })

      // When
      const chip = await screen.findByRole('button', { name: 'Sonnet 5.5' })

      // Then
      expect({ chip: chip.getAttribute('aria-haspopup'), noModel: launcherState().chip }).toEqual({
        chip: 'dialog',
        noModel: null,
      })
    })

    it('should start the Dojo with the model and effort on the chip', async () => {
      // Given
      const { user, storedDojos } = await renderAt('/', {
        connection: { inUse: 'claude-code', hasApiKey: false },
        models: MODELS,
      })
      await user.click(await screen.findByRole('button', { name: 'Sonnet 5.5' }))
      const menu = await screen.findByRole('dialog', { name: 'Claude' })
      await user.click(within(menu).getByRole('radio', { name: 'High' }))
      await user.keyboard('{Escape}')
      await screen.findByRole('button', { name: 'Sonnet 5.5 High' })

      // When
      await user.type(launcherBox(), 'Rust{Enter}')

      // Then
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      expect(
        storedDojos().map((dojo) => ({ name: dojo.name, model: dojo.model, effort: dojo.effort })),
      ).toEqual([{ name: 'Rust', model: 'sonnet', effort: 'high' }])
    })
  })

  describe('given Dojos', () => {
    it('should open on the newest when the app starts', async () => {
      // Given
      const { router } = mount('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        dojos: [B, A],
      })

      // When
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // Then
      expect({
        path: router.state.location.pathname,
        switcher: switcherTexts('B'),
      }).toEqual({ path: `/dojos/${B.id}/`, switcher: ['B'] })
    })

    it('should open on the newest active one, passing over an archived one', async () => {
      // Given
      const { router } = mount('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        dojos: [new Dojo({ ...B, archived: true }), A],
      })

      // When
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // Then
      expect({
        path: router.state.location.pathname,
        switcher: switcherTexts('A'),
      }).toEqual({ path: `/dojos/${A.id}/`, switcher: ['A'] })
    })

    it('should show the launcher at / after that', async () => {
      // Given
      const { router } = mount('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        dojos: [B, A],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })

      // When
      await act(() => router.navigate({ to: '/' }))

      // Then
      await screen.findByPlaceholderText('A topic, a skill or a question')
      const sidebar = screen.getByRole('navigation')
      expect({
        path: router.state.location.pathname,
        card: ['New Dojo', 'No Dojos yet', 'Pick a topic to start'].filter(
          (text) => within(sidebar).queryByText(text) !== null,
        ),
        intro: screen.queryByText('Each Dojo is one topic you learn with a tutor.') !== null,
      }).toEqual({ path: '/', card: ['New Dojo', 'Pick a topic to start'], intro: false })
    })
  })
})

describe('LauncherSwitcher', () => {
  describe('given Dojos, at the launcher', () => {
    it('should show the switcher, with New Dojo in place of an open Dojo', async () => {
      // Given
      const { user } = await launcherWith([B, A])

      // When
      await user.click(await launcherSwitcher())

      // Then
      expect(menuRows(await screen.findByRole('dialog', { name: 'Dojos' }))).toEqual([
        { text: 'B · Planning', current: false },
        { text: 'A · Planning', current: false },
      ])
    })

    it('should open the Dojo picked in its menu', async () => {
      // Given
      const { user, router } = await launcherWith([B, A])
      await user.click(await launcherSwitcher())

      // When
      await user.click(
        within(await screen.findByRole('dialog', { name: 'Dojos' })).getByRole('link', {
          name: /A/,
        }),
      )

      // Then
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      expect(router.state.location.pathname).toEqual(`/dojos/${A.id}/`)
    })

    it('should stay at the launcher on Undo of a Dojo archived from there', async () => {
      // Given
      const { user, router, storedDojos } = await launcherWith([B, A])
      await user.click(await launcherSwitcher())
      const menu = await screen.findByRole('dialog', { name: 'Dojos' })
      await user.hover(rowOf(menu, 'A'))
      await user.click(within(rowOf(menu, 'A')).getByRole('button', { name: 'Archive' }))
      const undo = within(await findToast()).getByRole('button', { name: 'Undo' })

      // When
      await user.click(undo)

      // Then
      await waitFor(() =>
        expect({
          path: router.state.location.pathname,
          archived: storedDojos().map((dojo) => [dojo.name, dojo.archived]),
        }).toEqual({
          path: '/',
          archived: [
            ['B', false],
            ['A', false],
          ],
        }),
      )
    })
  })

  describe("given a Dojo's tutor ends its turn while the learner is at the launcher", () => {
    it('should count it on the badge and mark it in the menu', async () => {
      // Given
      const { user, emitDojo } = await launcherWith([
        new Dojo({ ...B, turn: 'tutor' }),
        new Dojo({ ...A, turn: 'tutor' }),
      ])
      await user.click(await launcherSwitcher())
      const before = {
        badge: within(screen.getByRole('navigation')).queryByRole('status'),
        a: turnOf(await screen.findByRole('dialog', { name: 'Dojos' }), 'A'),
      }

      // When
      emitDojo({ _tag: 'TurnChanged', dojoId: A.id, seq: Seq.make(3), turn: 'learner' })

      // Then
      expect({
        before,
        badge: (await within(screen.getByRole('navigation')).findByRole('status')).textContent,
        a: turnOf(screen.getByRole('dialog', { name: 'Dojos' }), 'A'),
      }).toEqual({ before: { badge: null, a: 'tutor' }, badge: '1', a: 'learner' })
    })
  })

  describe("given a Dojo's tutor publishes its lesson while the learner is at the launcher", () => {
    it('should show its new phase in the menu', async () => {
      // Given
      const { user, emitDojo, setDojos } = await launcherWith([B, A])
      await user.click(await launcherSwitcher())
      const before = menuRows(await screen.findByRole('dialog', { name: 'Dojos' }))[1]?.text
      setDojos([B, new Dojo({ ...A, phase: 'studying' })])

      // When
      emitDojo({ _tag: 'LessonPublished', dojoId: A.id, number: LessonNumber.make(1) })

      // Then
      await waitFor(() =>
        expect({
          before,
          after: menuRows(screen.getByRole('dialog', { name: 'Dojos' }))[1]?.text,
        }).toEqual({ before: 'A · Planning', after: 'A · Studying' }),
      )
    })
  })

  describe('given only archived Dojos', () => {
    it('should show the switcher, so the learner can restore one', async () => {
      // Given
      const { user } = await launcherWith([new Dojo({ ...A, archived: true })])

      // When
      await user.click(await launcherSwitcher())

      // Then
      const menu = await screen.findByRole('dialog', { name: 'Dojos' })
      expect({
        rows: menuRows(menu),
        archived: within(menu).getByRole('button', { name: /Archived/ }).textContent,
      }).toEqual({ rows: [], archived: 'Archived1' })
    })
  })

  describe('given the open Dojo archived, the last one active', () => {
    it('should open it again on Undo from the launcher', async () => {
      // Given
      const { user, router } = mount('/', {
        connection: { inUse: 'api-key', hasApiKey: true },
        dojos: [A],
      })
      await screen.findByRole('textbox', { name: 'Message your tutor' })
      await user.click(
        await within(screen.getByRole('navigation')).findByRole('button', { name: /^A\b/ }),
      )
      const menu = await screen.findByRole('dialog', { name: 'Dojos' })
      await user.hover(rowOf(menu, 'A'))
      await user.click(within(rowOf(menu, 'A')).getByRole('button', { name: 'Archive' }))
      await screen.findByPlaceholderText('A topic, a skill or a question')

      // When
      await user.click(within(await findToast()).getByRole('button', { name: 'Undo' }))

      // Then
      await waitFor(() => expect(router.state.location.pathname).toEqual(`/dojos/${A.id}/`))
    })
  })
})

type FakeConnection = ConstructorParameters<typeof Connection>[0]

async function renderAt(path: string, options: RenderOptions = {}) {
  const rendered = mount(path, options)
  await screen.findByRole('heading', { name: 'What do you want to learn?' })
  return rendered
}

type RenderOptions = {
  connection?: FakeConnection
  workingApiKeys?: ReadonlyArray<string>
  claudeCode?: Found
  claudeCodeLogin?: boolean
  connectionUnreadable?: boolean
  dojosFailing?: boolean
  dojos?: ReadonlyArray<Dojo>
  models?: ReadonlyArray<Model>
}

function mount(path: string, options: RenderOptions = {}) {
  const user = userEvent.setup()
  const {
    connection,
    workingApiKeys = [],
    claudeCodeLogin = false,
    dojos = [],
    models = [],
  } = options
  const runtime = ManagedRuntime.make(
    Layer.mergeAll(
      InMemoryConnectionRepository.layer,
      InMemoryDojoRepository.layer,
      InMemorySessionRepository.layer,
      InMemoryServerEventRepository.layer,
      InMemoryFilesRepository.layer,
      InMemoryLessonRepository.layer,
      InMemoryExternalLinkRepository.layer,
      // Provided last, so it replaces the working repository while the store stays seedable.
      options.connectionUnreadable === true
        ? InMemoryConnectionRepository.layerFailing
        : Layer.empty,
      options.dojosFailing === true ? InMemoryDojoRepository.layerFailing : Layer.empty,
    ),
  )
  runtime.runSync(
    Effect.all([
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Effect.all([
          connection === undefined
            ? Effect.void
            : Ref.set(store.connection, new Connection(connection)),
          Ref.set(store.workingApiKeys, workingApiKeys),
          Ref.set(store.claudeCodeLogin, claudeCodeLogin),
          Ref.set(store.models, models),
        ]),
      ),
      InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, dojos)),
    ]),
  )
  const setClaudeCode = (found: Found) =>
    runtime.runSync(
      InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
        Ref.set(store.claudeCode, new ClaudeCode({ ...found, required: '2.1.100' })),
      ),
    )
  if (options.claudeCode !== undefined) setClaudeCode(options.claudeCode)
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    trailingSlash: 'always',
    context: { runtime, queryClient: createQueryClient() },
  })
  render(<RouterProvider router={router} />)
  const events = runtime.runSync(
    InMemoryServerEventRepository.InMemoryServerEventStore.useSync((store) => store),
  )
  return {
    user,
    router,
    storedDojos: () =>
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.get(store.dojos)),
      ),
    emit: (event: unknown) => act(() => events.emit('app', event)),
    emitDojo: (event: Api.DojoEventDto) => act(() => events.emit('dojo', event)),
    // Main lists the Dojos as they are now; the page learns of it only from a pushed event.
    setDojos: (next: ReadonlyArray<Dojo>) =>
      runtime.runSync(
        InMemoryDojoRepository.InMemoryDojoStore.use((store) => Ref.set(store.dojos, next)),
      ),
    // Main finds this Claude Code the next time it looks.
    setClaudeCode,
    setClaudeCodeLogin: (found: boolean) =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.set(store.claudeCodeLogin, found),
        ),
      ),
    holdAnswers: () =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) => store.answers.close),
      ),
    releaseAnswers: () =>
      act(() => {
        runtime.runSync(
          InMemoryConnectionRepository.InMemoryConnectionStore.use((store) => store.answers.open),
        )
      }),
    storedConnection: () =>
      runtime.runSync(
        InMemoryConnectionRepository.InMemoryConnectionStore.use((store) =>
          Ref.get(store.connection),
        ),
      ),
  }
}

// The app opens on the newest active Dojo, so the launcher is reached from there.
async function launcherWith(dojos: ReadonlyArray<Dojo>) {
  const rendered = mount('/', { connection: { inUse: 'api-key', hasApiKey: true }, dojos })
  if (dojos.some((dojo) => !dojo.archived))
    await screen.findByRole('textbox', { name: 'Message your tutor' })
  await act(() => rendered.router.navigate({ to: '/' }))
  await screen.findByPlaceholderText('A topic, a skill or a question')
  return rendered
}

// At the launcher the switcher is named after New Dojo, which takes the open Dojo's place.
function launcherSwitcher() {
  return within(screen.getByRole('navigation')).findByRole('button', { name: /^New Dojo\b/ })
}

// Each active Dojo's row as the words the eye sees, and whether it is the open one.
function menuRows(menu: HTMLElement) {
  const [active] = within(menu).getAllByRole('list')
  return within(active as HTMLElement)
    .queryAllByRole('link')
    .map((row) => ({
      text: [...row.children]
        .filter((part) => part.getAttribute('aria-hidden') !== 'true')
        .map((part) => part.textContent)
        .join(' · '),
      current: row.getAttribute('aria-current') === 'page',
    }))
}

// The turn the marker on the row of the Dojo with this name shows.
function turnOf(menu: HTMLElement, name: string) {
  return (
    rowOf(menu, name).querySelector<HTMLElement>("[data-slot='turn-marker']")?.dataset.turn ?? null
  )
}

function rowOf(menu: HTMLElement, name: string) {
  const found = within(menu)
    .getAllByRole('listitem')
    // A one-letter name matches its monogram too.
    .find((item) => within(item).queryAllByText(name, { exact: true }).length > 0)
  expect(found).toBeDefined()
  return found as HTMLElement
}

// The toast sits outside the sidebar, whose badge is a status too.
function findToast() {
  return waitFor(() => {
    const found = screen.queryAllByRole('status').find((status) => status.closest('nav') === null)
    expect(found).toBeDefined()
    return found as HTMLElement
  })
}

async function renderUnlocked(options: RenderOptions = {}) {
  const rendered = await renderAt('/', {
    connection: { inUse: 'api-key', hasApiKey: true },
    ...options,
  })
  await screen.findByPlaceholderText('A topic, a skill or a question')
  return rendered
}

function launcherBox() {
  return screen.getByRole('textbox', { name: 'What do you want to learn?' })
}

// The texts of the switcher that the sidebar shows, in the order asked.
function switcherTexts(...texts: ReadonlyArray<string>) {
  const sidebar = screen.getByRole('navigation')
  return texts.filter((text) => within(sidebar).queryAllByText(text).length > 0)
}

function launcherState() {
  const box = screen.getByRole('textbox', { name: 'What do you want to learn?' })
  return {
    disabled: box.hasAttribute('disabled'),
    placeholder: box.getAttribute('placeholder'),
    chip: screen.queryByText('No model yet')?.textContent ?? null,
  }
}

// Each card's radio is named by its title, plus "In use" on the card in use.
const RADIO_NAMES = ['Claude Code login', 'Claude Code login In use', 'API key', 'API key In use']

function panelState(panel: HTMLElement) {
  const inPanel = within(panel)
  const continueButton = inPanel.queryByRole('button', { name: 'Continue' })
  return {
    intro: inPanel.getByText(/^(Your tutor runs|How your tutor)/).textContent,
    radios: RADIO_NAMES.flatMap((name) => {
      const radio = inPanel.queryByRole('radio', { name })
      return radio === null
        ? []
        : [{ name, checked: radio.getAttribute('aria-checked') === 'true' }]
    }),
    continue:
      continueButton === null ? null : { disabled: continueButton.hasAttribute('disabled') },
    close: inPanel.queryByRole('button', { name: 'Close' }) !== null,
  }
}

type Found = Pick<ClaudeCode, 'status' | 'installed'>

const READY: Found = { status: 'ready', installed: '2.1.100' }

const MISSING: Found = { status: 'missing', installed: null }

function notices() {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="claude-code-notice"]')]
}

// The notice once no check is on its way, as each place that shows it looks for Claude Code again.
function findNotice() {
  return waitFor(() => {
    const notice = notices()[0] as HTMLElement
    expect(noticeState(notice).checkAgain).toEqual({ disabled: false })
    return notice
  })
}

// What the notice says line by line, the pages it links to, and its button.
function noticeState(notice: HTMLElement) {
  return {
    says: [...within(notice).getByRole('status').children].map((line) => line.textContent),
    docs: within(notice)
      .queryAllByRole('link')
      .map((link) => link.getAttribute('href')),
    checkAgain: {
      disabled: within(notice)
        .getByRole('button', { name: 'Check again' })
        .hasAttribute('disabled'),
    },
  }
}

const SWITCHED_TO_API_KEY = 'Switched to your API key. Your tutor uses it from its next turn.'

const SWITCHED_TO_LOGIN =
  'Switched to your Claude Code login. Your tutor uses it from its next turn.'

const FOUND_LOGIN = 'Found on this Mac'

const NO_LOGIN =
  'No Claude Code login on this Mac. Open Terminal, run claude and sign in, then check again.'

const PANEL_MESSAGES = [
  'The key works. Saved encrypted on this Mac.',
  "The key didn't work. Check it and try again.",
  "Dojo couldn't check the key. Try again.",
  FOUND_LOGIN,
  NO_LOGIN,
  "Dojo couldn't look for a Claude Code login. Try again.",
  SWITCHED_TO_API_KEY,
  SWITCHED_TO_LOGIN,
]

// A message may set part of its text in code, so it is matched on its element's whole text.
function panelMessages(panel: HTMLElement) {
  return PANEL_MESSAGES.filter(
    (message) =>
      within(panel).queryAllByText((_, element) => element?.textContent === message).length > 0,
  )
}

function settingsRegions() {
  return ['Connect Claude', 'Claude'].filter(
    (name) => screen.queryByRole('region', { name }) !== null,
  )
}

function screenState() {
  return {
    navigation: screen.queryByRole('navigation') !== null,
    showSidebar: screen.queryByRole('button', { name: 'Show sidebar' }) !== null,
    chat: screen.queryByRole('complementary') !== null,
    showChat: screen.queryByRole('button', { name: /chat/ }) !== null,
  }
}

// The system appearance is a boundary the test drives, so matchMedia answers from a switch.
function fakeColorScheme(scheme: 'light' | 'dark') {
  const listeners = new Set<(event: MediaQueryListEvent) => void>()
  let dark = scheme === 'dark'
  window.matchMedia = (media: string) =>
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
    }) as MediaQueryList
  return {
    change(next: 'light' | 'dark') {
      dark = next === 'dark'
      for (const listener of listeners)
        listener({ matches: dark, media: '' } as MediaQueryListEvent)
    },
  }
}
