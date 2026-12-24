import { readdir, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'

import { expect, type Locator } from '@playwright/test'

import { launchApp, test } from './launch-app'

test.describe('Creating a Dojo', () => {
  // The provider fake is read only by the unpackaged app.
  test.skip(({ executablePath }) => executablePath !== undefined)

  test("should write the Dojo's folder and stream the tutor's reply into its interview", async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: '1' } })

    try {
      const panel = window.getByRole('region', { name: 'Connect Claude' })
      await panel.getByRole('radio', { name: 'Claude Code login' }).click()
      await panel.getByRole('button', { name: 'Continue' }).click()
      const box = window.getByRole('textbox', { name: 'What do you want to learn?' })
      await box.fill('Sourdough')

      // When
      await box.press('Enter')

      // Then
      await expect(window.getByRole('textbox', { name: 'Message your tutor' })).toBeVisible()
      await expect(window.getByText('Hi! What do you want to learn this for?')).toBeVisible()
      const [id] = await readdir(join(userData, 'dojos'))
      const file = JSON.parse(
        await readFile(join(userData, 'dojos', id ?? '', '.dojo', 'dojo.json'), 'utf8'),
      ) as { topic: unknown }
      expect(file.topic).toEqual('Sourdough')
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })

  test('should break the line on ⇧↵ and ⌥↵, in the launcher and in the chat', async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: '1' } })

    try {
      const panel = window.getByRole('region', { name: 'Connect Claude' })
      await panel.getByRole('radio', { name: 'Claude Code login' }).click()
      await panel.getByRole('button', { name: 'Continue' }).click()
      const launcher = window.getByRole('textbox', { name: 'What do you want to learn?' })
      const composer = window.getByRole('textbox', { name: 'Message your tutor' })
      const typeThreeLines = async (box: Locator) => {
        await box.press('a')
        await box.press('Shift+Enter')
        await box.press('b')
        await box.press('Alt+Enter')
        await box.press('c')
      }

      // When
      await typeThreeLines(launcher)
      const topic = await launcher.inputValue()
      await launcher.press('Enter')
      await typeThreeLines(composer)

      // Then
      expect({ topic, message: await composer.locator('p').allTextContents() }).toEqual({
        topic: 'a\nb\nc',
        message: ['a', 'b', 'c'],
      })
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })

  test('should keep the cursor in view and undo on ⌘Z, after ⌥↵ in the launcher', async () => {
    // Given
    const { app, window, userData } = await launchApp({ env: { DOJO_FAKE_PROVIDER: '1' } })

    try {
      const panel = window.getByRole('region', { name: 'Connect Claude' })
      await panel.getByRole('radio', { name: 'Claude Code login' }).click()
      await panel.getByRole('button', { name: 'Continue' }).click()
      const launcher = window.getByRole('textbox', { name: 'What do you want to learn?' })
      await launcher.press('a')

      // When
      for (let line = 0; line < 6; line++) await launcher.press('Alt+Enter')
      const hiddenBelow = await launcher.evaluate(
        (box) => box.scrollHeight - box.clientHeight - box.scrollTop,
      )
      await launcher.press('Meta+z')

      // Then
      expect(hiddenBelow).toBeLessThan(8)
      await expect(launcher).toHaveValue(`a${'\n'.repeat(5)}`)
    } finally {
      await app.close()
      await rm(userData, { recursive: true, force: true })
    }
  })
})
