import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'

import { expect } from '@playwright/test'

import { test } from './launch-app'

test.describe('The packaged app', () => {
  test.skip(({ executablePath }) => executablePath === undefined)

  test('should carry the notices of the code it includes', async ({ executablePath }) => {
    // Given
    const resources = join(dirname(executablePath!), '../Resources')

    // When
    const notices = await readFile(join(resources, 'THIRD-PARTY-NOTICES.txt'), 'utf8')

    // Then
    for (const component of ['react', 'mermaid', 'katex', 'shiki', 'effect', 'zod']) {
      expect(notices).toMatch(new RegExp(`^${component} \\d`, 'm'))
    }
    expect(notices).toContain('Copyright (c) 2026 Matt Pocock')
    expect(notices).toContain('Copyright (c) 2023 shadcn')
    expect(notices).toContain('© Anthropic PBC')
  })
})
