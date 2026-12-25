import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { _electron, test as base, type ElectronApplication, type Page } from '@playwright/test'

export type SmokeOptions = { executablePath: string | undefined }

const openApps = new Set<ElectronApplication>()

export const test = base.extend<SmokeOptions & { closeOpenApps: void }>({
  executablePath: [undefined, { option: true }],
  // Playwright takes an Electron app's screenshot as the app closes, and a test that runs out of
  // time never gets to close it.
  closeOpenApps: [
    // Playwright only accepts a destructured first argument.
    // oxlint-disable-next-line no-empty-pattern
    async ({}, use) => {
      await use()
      await Promise.all([...openApps].map((app) => app.close()))
    },
    { auto: true },
  ],
})

export const launchApp = async (
  options: { env?: Record<string, string>; executablePath?: string | undefined } = {},
): Promise<{ app: ElectronApplication; window: Page; userData: string }> => {
  const userData = await mkdtemp(join(tmpdir(), 'dojo-smoke-'))
  const app = await _electron.launch({
    ...(options.executablePath === undefined
      ? { args: ['.'] }
      : { executablePath: options.executablePath }),
    // Playwright replaces the environment instead of extending it.
    // DOJO_HIDDEN comes first, so DOJO_HIDDEN=0 shows the windows of a run to watch.
    env: { DOJO_HIDDEN: '1', ...inheritedEnv(), ...options.env, DOJO_USER_DATA: userData },
  })
  openApps.add(app)
  app.on('close', () => openApps.delete(app))
  const window = await app.firstWindow()
  return { app, window, userData }
}

const inheritedEnv = (): Record<string, string> =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined,
    ),
  )
