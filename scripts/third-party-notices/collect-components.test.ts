import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { createPackage } from '@electron/asar'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { collectComponents } from './collect-components.ts'
import type { Supplements } from './supplements.ts'

const noSupplements: Supplements = { copied: [], packages: {}, grammars: [] }

describe('collectComponents', () => {
  let folder: string

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'dojo-notices-'))
  })

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
  })

  describe('given packages in a bundle and in the asar', () => {
    it('should list each one once, with its license', async () => {
      // Given
      const react = {
        'package.json': JSON.stringify({ name: 'react', version: '19.0.0', license: 'MIT' }),
        LICENSE: 'Copyright (c) Meta',
        'index.js': 'export {}',
      }
      const zod = {
        'package.json': JSON.stringify({ name: 'zod', version: '4.0.0', license: 'MIT' }),
        'LICENSE.md': 'Copyright (c) Colin McDonnell',
      }
      const app = await packagedApp(folder, {
        installed: { react },
        packed: { react, zod },
        bundled: ['apps/client/main.ts', 'node_modules/react/index.js'],
        own: ['apps/client/main.ts'],
      })

      // When
      const components = await collectComponents({ ...app, supplements: noSupplements })

      // Then
      expect(components).toEqual([
        { kind: 'package', name: 'react 19.0.0', license: 'MIT', notice: 'Copyright (c) Meta' },
        {
          kind: 'package',
          name: 'zod 4.0.0',
          license: 'MIT',
          notice: 'Copyright (c) Colin McDonnell',
        },
      ])
    })
  })

  describe('given a bundled file that credits other code in a comment', () => {
    it('should keep the credit, and leave out the comments its license already covers', async () => {
      // Given
      const app = await packagedApp(folder, {
        installed: {
          vfile: {
            'package.json': JSON.stringify({ name: 'vfile', version: '6.0.0', license: 'MIT' }),
            license: 'Copyright (c) Titus Wormer',
            'index.js':
              '/* Copyright (c) Titus Wormer */\n// Copyright (c) 2013 James Halliday\n// MIT\nexport {}',
          },
        },
        bundled: ['node_modules/vfile/index.js'],
      })

      // When
      const components = await collectComponents({ ...app, supplements: noSupplements })

      // Then
      expect(components).toEqual([
        {
          kind: 'package',
          name: 'vfile 6.0.0',
          license: 'MIT',
          notice: 'Copyright (c) Titus Wormer\n\nCopyright (c) 2013 James Halliday\nMIT',
        },
      ])
    })
  })

  describe('given a package without a license file', () => {
    const format = {
      'package.json': JSON.stringify({ name: 'format', version: '0.2.2', license: 'MIT' }),
    }

    it('should fail and name it', async () => {
      // Given
      const app = await packagedApp(folder, { packed: { format } })

      // When
      const collected = collectComponents({ ...app, supplements: noSupplements })

      // Then
      await expect(collected).rejects.toThrow('format 0.2.2 has no license file')
    })

    it('should take the license from the supplements', async () => {
      // Given
      const app = await packagedApp(folder, { packed: { format } })
      const supplements = { ...noSupplements, packages: { format: 'Copyright Sami Samhuri' } }

      // When
      const components = await collectComponents({ ...app, supplements })

      // Then
      expect(components).toEqual([
        { kind: 'package', name: 'format 0.2.2', license: 'MIT', notice: 'Copyright Sami Samhuri' },
      ])
    })
  })

  describe('given a bundled file from no known package', () => {
    it('should fail and name it', async () => {
      // Given
      const app = await packagedApp(folder, { bundled: ['some-tool/helper.js'] })

      // When
      const collected = collectComponents({ ...app, supplements: noSupplements })

      // Then
      await expect(collected).rejects.toThrow('some-tool/helper.js is in a bundle')
    })
  })

  describe('given copied code', () => {
    const teach = {
      name: 'teach',
      license: 'MIT',
      source: 'https://example.com/teach',
      within: 'apps/server/teach.prompt.md',
      notice: 'Copyright (c) Matt Pocock',
    }

    it('should list it when a bundle holds it', async () => {
      // Given
      const app = await packagedApp(folder, { bundled: [teach.within], own: [teach.within] })

      // When
      const components = await collectComponents({
        ...app,
        supplements: { ...noSupplements, copied: [teach] },
      })

      // Then
      const { within: _, ...component } = teach
      expect(components).toEqual([{ kind: 'copied', ...component }])
    })

    it('should fail when it has moved', async () => {
      // Given
      const app = await packagedApp(folder, {})

      // When
      const collected = collectComponents({
        ...app,
        supplements: { ...noSupplements, copied: [teach] },
      })

      // Then
      await expect(collected).rejects.toThrow('no bundled file is in apps/server/teach.prompt.md')
    })
  })

  describe('given Shiki grammars', () => {
    const shiki = {
      '@shikijs/langs': {
        'package.json': JSON.stringify({
          name: '@shikijs/langs',
          version: '4.0.0',
          license: 'MIT',
          devDependencies: { 'tm-grammars': '^1.0.0' },
        }),
        LICENSE: 'Copyright (c) Anthony Fu',
        'dist/ada.mjs': '',
        'dist/yaml.mjs': '',
      },
    }
    const grammars = (version: string) => ({
      'tm-grammars': {
        'package.json': JSON.stringify({ name: 'tm-grammars', version, type: 'module' }),
        'index.js': `export const grammars = ${JSON.stringify(
          ['ada', 'css', 'tcl', 'yaml'].map((name) => ({ name, source: `https://${name}.dev` })),
        )}`,
        NOTICE: ['ada', 'css']
          .map(
            (name) =>
              `=====\nFiles:   ${name}.json\nLicense: https://${name}.dev/LICENSE\nSPDX:    ${name === 'ada' ? 'GPL-3.0' : 'MIT'}\n-----\nCopyright ${name}\n`,
          )
          .join('\n'),
      },
    })
    const module = (name: string) => `node_modules/@shikijs/langs/dist/${name}.mjs`
    const bundled = [module('css'), module('yaml')]
    const supplements = {
      ...noSupplements,
      grammars: [{ names: ['yaml'], license: 'TextMate', notice: 'Copyright yaml' }],
    }

    it('should list the bundled ones', async () => {
      // Given
      const app = await packagedApp(folder, {
        installed: { ...shiki, ...grammars('1.0.0') },
        bundled,
      })

      // When
      const components = await collectComponents({ ...app, supplements })

      // Then
      expect(components.filter(({ kind }) => kind !== 'package')).toEqual([
        {
          kind: 'highlighting',
          name: 'Shiki grammar css',
          license: 'MIT',
          source: 'https://css.dev',
          notice: 'Copyright css',
        },
        {
          kind: 'highlighting',
          name: 'Shiki grammar yaml',
          license: 'TextMate',
          source: 'https://yaml.dev',
          notice: 'Copyright yaml',
        },
      ])
    })

    it('should fail when one is under the GPL or states no license', async () => {
      // Given
      const app = await packagedApp(folder, {
        installed: { ...shiki, ...grammars('1.0.0') },
        bundled: [module('ada'), module('tcl')],
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow(
        '- Shiki grammar tcl states no license: https://tcl.dev\n' +
          '- Shiki grammar ada is under the GPL-3.0 license',
      )
    })

    it('should fail when the notices are of another version', async () => {
      // Given
      const app = await packagedApp(folder, {
        installed: { ...shiki, ...grammars('1.1.0') },
        bundled,
      })

      // When
      const collected = collectComponents({ ...app, supplements })

      // Then
      await expect(collected).rejects.toThrow('built from tm-grammars 1.0.0, not 1.1.0')
    })
  })
})

type Packages = Record<string, Record<string, string>>

async function packagedApp(
  folder: string,
  app: { installed?: Packages; packed?: Packages; bundled?: string[]; own?: string[] },
) {
  const root = join(folder, 'root')
  const packed = join(folder, 'packed')
  const asar = join(folder, 'app.asar')

  writePackages(root, app.installed ?? {})
  for (const file of app.own ?? []) write(join(root, file), '')
  for (const [bundle, files] of Object.entries({
    main: app.bundled ?? [],
    preload: [],
    renderer: [],
  })) {
    write(join(root, 'out/third-party', `${bundle}.json`), JSON.stringify(files))
  }

  write(join(packed, 'package.json'), '{}')
  writePackages(packed, app.packed ?? {})
  await createPackage(packed, asar)
  return { root, asar }
}

function writePackages(root: string, packages: Packages) {
  for (const [name, files] of Object.entries(packages)) {
    for (const [file, content] of Object.entries(files)) {
      write(join(root, 'node_modules', name, file), content)
    }
  }
}

function write(file: string, content: string) {
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, content)
}
