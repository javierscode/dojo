import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { createPackage } from '@electron/asar'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { collectComponents } from './collect-components.ts'
import { leftOutGrammars } from './leave-out-grammars.plugin.ts'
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
      await expect(collected).rejects.toThrow('- zod 4.0.0 has no license')
    })

    it('should fail when its only notices are of code it copied', async () => {
      // Given
      const app = await packagedApp(folder, {
        bundled: [{ name: 'mermaid', version: '13.0.0', identifier: 'MIT', text: '' }],
        installed: { 'mermaid/THIRD_PARTY_NOTICES': 'd3 license' },
        packed: { 'zod/package.json': JSON.stringify(zod), 'zod/vendor/LICENSE': 'Vendor license' },
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow(
        '- mermaid 13.0.0 has no license\n- zod 4.0.0 has no license',
      )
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

  describe('given a package and the license it states', () => {
    it.each([
      ['GPL-3.0-only', 'License'],
      ['(LGPL-3.0-or-later)', 'License'],
      ['MIT AND AGPL-3.0', 'License'],
      ['GPL-2.0 OR GPL-3.0', 'License'],
      ['GPL-3.0-only AND (MIT OR Apache-2.0)', 'License'],
      ['SEE LICENSE IN LICENSE', '    GNU LESSER GENERAL PUBLIC LICENSE\n    Version 3'],
      [undefined, '### GNU GENERAL PUBLIC LICENSE\nVersion 3'],
    ])('should fail under %s', async (license, text) => {
      // Given
      const app = await packagedApp(folder, {
        packed: { 'zod/package.json': JSON.stringify({ ...zod, license }), 'zod/LICENSE': text },
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow('- zod 4.0.0 is under a GPL license')
    })

    it('should take the other license when it offers one besides the GPL', async () => {
      // Given
      const license = '(MIT OR GPL-3.0-or-later)'
      const app = await packagedApp(folder, {
        packed: { 'zod/package.json': JSON.stringify({ ...zod, license }), 'zod/LICENSE': 'Text' },
      })

      // When
      const components = await collectComponents({ ...app, supplements })

      // Then
      expect(components).toEqual([{ kind: 'package', name: 'zod 4.0.0', license, notice: 'Text' }])
    })
  })

  describe('given the Claude Agent SDK', () => {
    it('should list it as proprietary', async () => {
      // Given
      const sdk = '@anthropic-ai/claude-agent-sdk'
      const manifest = { name: sdk, version: '1.0.0', license: 'SEE LICENSE IN README.md' }
      const app = await packagedApp(folder, {
        packed: {
          [`${sdk}/package.json`]: JSON.stringify(manifest),
          [`${sdk}/LICENSE.md`]: 'Terms',
        },
      })

      // When
      const components = await collectComponents({ ...app, supplements })

      // Then
      expect(components).toEqual([
        { kind: 'proprietary', name: `${sdk} 1.0.0`, license: 'see below', notice: 'Terms' },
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

    it('should fail when the renderer still holds one Dojo leaves out', async () => {
      // Given
      const app = await packagedApp(folder, {
        chunks: { 'glsl-87654321.js': 'x'.repeat(3000), 'nginx-12345678.js': undefined },
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow(
        '- glsl is a grammar the app should leave out\n- nginx is a grammar the app should leave out',
      )
    })

    it('should fail when another one is under the GPL or states no license', async () => {
      // Given
      const app = await packagedApp(folder, { grammars: { fortran: 'GNU', cobol: undefined } })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow(
        '- cobol: https://cobol.dev has no license\n' +
          '- fortran: https://fortran.dev is under a GPL license',
      )
    })

    it('should fail when only the notice of one says it is under the GPL', async () => {
      // Given
      const notice =
        '====\nFiles:   basic.json\nLicense: https://basic.dev\nSPDX:    NOASSERTION\n----\n' +
        'GNU GENERAL PUBLIC LICENSE\nVersion 3'
      const app = await packagedApp(folder, {
        grammars: { basic: undefined },
        installed: { 'tm-grammars/NOTICE': notice },
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow('- basic: https://basic.dev is under a GPL license')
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

type Files = Record<string, string | undefined>

async function packagedApp(
  folder: string,
  app: {
    bundled?: { name: string; version: string; identifier: string; text: string }[]
    /** Files in the repository's `node_modules`. */
    installed?: Files
    /** Files in the asar's `node_modules`. */
    packed?: Files
    /** Scripts in the renderer, besides an empty one for each grammar Dojo leaves out. */
    chunks?: Files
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
  write(join(folder, 'packed/out/renderer/assets'), {
    ...Object.fromEntries([...leftOutGrammars].map((name) => [`${name}-12345678.js`, ''])),
    ...app.chunks,
  })
  await createPackage(join(folder, 'packed'), asar)
  return { root, asar }
}

function write(folder: string, files: Files) {
  for (const [file, content] of Object.entries(files)) {
    if (content === undefined) continue
    mkdirSync(dirname(join(folder, file)), { recursive: true })
    writeFileSync(join(folder, file), content)
  }
}
