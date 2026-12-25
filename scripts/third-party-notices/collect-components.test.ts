import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { createPackage } from '@electron/asar'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { collectComponents } from './collect-components.ts'
import type { Supplements } from './supplements.ts'

const supplements: Supplements = { copied: [], unlisted: [], packages: {}, grammars: [] }
const zod = { name: 'zod', version: '4.0.0', license: 'MIT' }

describe('collectComponents', () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'dojo-notices-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  describe('given packages in a bundle, in the asar and in the supplements', () => {
    it('should list each one once, with all its notices', async () => {
      // Given
      const app = await packagedApp(folder, {
        bundled: [
          { name: 'mermaid', version: '13.0.0', identifier: 'MIT', text: 'Mermaid license' },
          { name: 'zod', version: '4.0.0', identifier: 'MIT', text: 'Zod license' },
        ],
        installed: {
          'mermaid/THIRD_PARTY_NOTICES': 'd3 license',
          'tailwindcss/package.json': '{"name":"tailwindcss","version":"4.0.0","license":"MIT"}',
          'tailwindcss/LICENSE': 'Tailwind license',
        },
        packed: { 'zod/package.json': JSON.stringify(zod), 'zod/LICENSE': 'Zod license' },
      })

      // When
      const components = await collectComponents({
        ...app,
        supplements: { ...supplements, unlisted: ['tailwindcss'] },
      })

      // Then
      const listed = { kind: 'package', license: 'MIT' }
      expect(components).toEqual([
        { ...listed, name: 'mermaid 13.0.0', notice: 'Mermaid license\n\nd3 license' },
        { ...listed, name: 'zod 4.0.0', notice: 'Zod license' },
        { ...listed, name: 'tailwindcss 4.0.0', notice: 'Tailwind license' },
      ])
    })
  })

  describe('given a package without a license file', () => {
    it('should fail and name it', async () => {
      // Given
      const app = await packagedApp(folder, { packed: { 'zod/package.json': JSON.stringify(zod) } })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow('- zod 4.0.0 has no license text')
    })

    it('should take the license from the supplements', async () => {
      // Given
      const app = await packagedApp(folder, { packed: { 'zod/package.json': JSON.stringify(zod) } })

      // When
      const components = await collectComponents({
        ...app,
        supplements: { ...supplements, packages: { zod: 'Zod license' } },
      })

      // Then
      expect(components).toEqual([
        { kind: 'package', name: 'zod 4.0.0', license: 'MIT', notice: 'Zod license' },
      ])
    })
  })

  describe('given grammars from other projects', () => {
    it('should list them, without the ones Dojo leaves out', async () => {
      // Given
      const app = await packagedApp(folder, { grammars: { css: 'MIT', nginx: 'GPL-3.0' } })

      // When
      const components = await collectComponents({ ...app, supplements })

      // Then
      expect(components).toEqual([
        { kind: 'grammar', name: 'css: https://css.dev', license: 'MIT', notice: 'css license' },
      ])
    })

    it('should fail when another one is under the GPL or states no license', async () => {
      // Given
      const app = await packagedApp(folder, { grammars: { fortran: 'GPL-3.0', cobol: undefined } })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow(
        '- fortran: https://fortran.dev is under the GPL-3.0 license\n' +
          '- cobol: https://cobol.dev has no license text',
      )
    })

    it('should fail when the notices are of another version than the grammars', async () => {
      // Given
      const app = await packagedApp(folder, {
        installed: { 'tm-grammars/package.json': '{"version":"1.1.0"}' },
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow('built from tm-grammars 1.0.0, not 1.1.0')
    })
  })
})

type Files = Record<string, string>

async function packagedApp(
  folder: string,
  app: {
    bundled?: { name: string; version: string; identifier: string; text: string }[]
    /** Files in the repository's `node_modules`. */
    installed?: Files
    /** Files in the asar's `node_modules`. */
    packed?: Files
    /** The license tm-grammars gives for each grammar. */
    grammars?: Record<string, string | undefined>
  },
) {
  const root = join(folder, 'root')
  const asar = join(folder, 'app.asar')
  const grammars = Object.entries(app.grammars ?? {})

  for (const bundle of ['main', 'preload', 'renderer']) {
    const listed = bundle === 'renderer' ? (app.bundled ?? []) : []
    write(join(root, 'out', bundle), { 'licenses.json': JSON.stringify(listed) })
  }
  write(join(root, 'node_modules'), {
    '@shikijs/langs/package.json': '{"devDependencies":{"tm-grammars":"^1.0.0"}}',
    'tm-grammars/package.json': '{"version":"1.0.0"}',
    'tm-grammars/LICENSE': 'tm-grammars license',
    'tm-grammars/index.js': `exports.injections = []; exports.grammars = ${JSON.stringify(
      grammars.map(([name]) => ({ name, source: `https://${name}.dev` })),
    )}`,
    'tm-grammars/NOTICE': grammars
      .filter(([, license]) => license !== undefined)
      .map(
        ([name, license]) =>
          `====\nFiles:   ${name}.json\nLicense: https://${name}.dev\nSPDX:    ${license}\n----\n${name} license\n\n`,
      )
      .join(''),
    ...app.installed,
  })

  write(folder, { 'packed/package.json': '{}' })
  write(join(folder, 'packed/node_modules'), app.packed ?? {})
  await createPackage(join(folder, 'packed'), asar)
  return { root, asar }
}

function write(folder: string, files: Files) {
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    writeFileSync(join(folder, file), content)
  }
}
