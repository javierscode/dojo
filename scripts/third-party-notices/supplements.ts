import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The license facts that no installed package or build states, so they are written down here. */
export interface Supplements {
  /** Code copied into Dojo's own files, or shipped by a package under another license. */
  readonly copied: readonly {
    readonly name: string
    readonly license: string
    readonly notice: string
  }[]
  /** Installed packages in the bundles that Vite doesn't list: stylesheets, and its own helpers. */
  readonly unlisted: readonly string[]
  /** Notices of the packages published without a license file, by package name. */
  readonly packages: Readonly<Record<string, string>>
  /** Licenses that tm-grammars didn't find, though the grammars' projects state them. */
  readonly grammars: readonly {
    readonly names: readonly string[]
    readonly license: string
    readonly notice: string
  }[]
}

const text = (file: string) =>
  readFileSync(join(import.meta.dirname, 'licenses', file), 'utf8').trim()
const mit = (copyright: string) => `${copyright}\n\n${text('mit.txt')}`
const apache = (copyright: string) =>
  `${copyright}\n\nLicensed under the Apache License, Version 2.0, given in full elsewhere in this file.`

export const supplements: Supplements = {
  copied: [
    {
      name: "The tutor's prompt, adapted from the `teach` skill: https://github.com/mattpocock/skills",
      license: 'MIT',
      notice: mit('Copyright (c) 2026 Matt Pocock'),
    },
    {
      name: 'The interface components, adapted from shadcn/ui: https://github.com/shadcn-ui/ui',
      license: 'MIT',
      notice: mit('Copyright (c) 2023 shadcn'),
    },
    {
      name: 'The Catppuccin themes for code: https://github.com/catppuccin/vscode',
      license: 'MIT',
      notice: mit('Copyright (c) 2021 Catppuccin'),
    },
    {
      name: 'ansi-sequence-parser, inside @shikijs/core: https://github.com/blake-mealey/ansi-sequence-parser',
      license: 'MIT',
      notice: 'By Blake Mealey, who states the license in package.json and publishes no text.',
    },
    {
      name: 'The KaTeX fonts: https://github.com/KaTeX/katex-fonts',
      license: 'OFL-1.1',
      notice: text('katex-fonts.txt'),
    },
  ],
  unlisted: ['shadcn', 'tailwindcss', 'tw-animate-css', 'vite', 'vite/node_modules/rolldown'],
  packages: {
    format: mit('Copyright © 2010-2026 Sami Samhuri, https://samhuri.net <sami@samhuri.net>'),
    'rehype-katex': mit('Copyright (c) Junyoung Choi <fluke8259@gmail.com>'),
    'remark-math': mit('Copyright (c) Junyoung Choi <fluke8259@gmail.com>'),
    standardwebhooks: mit('Copyright (c) 2023 Standard Webhooks'),
  },
  grammars: [
    {
      names: ['abap', 'applescript', 'erb', 'logo', 'mipsasm', 'po', 'toml', 'yaml'],
      license: 'TextMate bundle license',
      notice: text('textmate-bundles.txt'),
    },
    {
      names: ['hurl'],
      license: 'MIT',
      notice:
        'By Niklas Mollenhauer, who states the license in package.json and publishes no text.',
    },
    { names: ['kusto'], license: 'Apache-2.0', notice: apache('Copyright 2016 Josef Sin') },
    { names: ['matlab'], license: 'BSD-2-Clause', notice: text('matlab-grammar.txt') },
    {
      names: ['rel'],
      license: 'MIT',
      notice: 'By RelationalAI, which states the license in the README and publishes no text.',
    },
    {
      names: ['sparql', 'turtle'],
      license: 'Apache-2.0',
      notice: apache('Copyright 2017 Stardog Union.'),
    },
  ],
}
