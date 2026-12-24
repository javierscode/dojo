import { rm } from 'node:fs/promises'

import { expect } from '@playwright/test'

import { launchApp, test } from './launch-app'

test.describe('Dojo', () => {
  test('should open one window on the launcher', async ({ executablePath }) => {
    // Given
    const { app, window, userData } = await launchApp({ executablePath })

    try {
      // When
      const heading = window.getByRole('heading', { name: 'What do you want to learn?' })

      // Then
      await expect(heading).toBeVisible()
      await expect(window).toHaveTitle('Dojo')
      expect(app.windows()).toHaveLength(1)
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })

  test('should keep the window large enough for the sidebar, the lesson and the chat', async ({
    executablePath,
  }) => {
    // Given
    const { app, userData } = await launchApp({ executablePath })

    try {
      // When
      const minimumSize = await app.evaluate(({ BrowserWindow }) =>
        BrowserWindow.getAllWindows()[0]?.getMinimumSize(),
      )

      // Then
      expect(minimumSize).toEqual([960, 600])
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })

  test('should keep its data in the temporary folder', async ({ executablePath }) => {
    // Given
    const { app, userData } = await launchApp({ executablePath })

    try {
      // When
      const appUserData = await app.evaluate(({ app }) => app.getPath('userData'))
      const appName = await app.evaluate(({ app }) => app.getName())

      // Then
      expect(appUserData).toEqual(userData)
      // The name picks the default data folder, so the learner's Dojos live in "Dojo".
      expect(appName).toEqual('Dojo')
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })

  test('should quit when the system asks it to', async ({ executablePath }) => {
    // Given
    const { app, window, userData } = await launchApp({ executablePath })
    const main = app.process()

    try {
      // Still starting, main answers slowly enough to hide a quit that starts inside another.
      await expect(
        window.getByRole('heading', { name: 'What do you want to learn?' }),
      ).toBeVisible()

      // When
      main.kill('SIGTERM')

      // Then
      await expect.poll(() => main.exitCode).toEqual(0)
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })
})
