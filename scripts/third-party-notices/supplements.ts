import { readFileSync } from 'node:fs'
import { join } from 'node:path'

/** The license facts that no installed package states, so they are written down here. */
export interface Supplements {
  /** Code copied into Dojo's own source, or shipped by a package under another license. */
  readonly copied: readonly {
    readonly name: string
    readonly license: string
    readonly source: string
    /** The bundled file or folder that holds it. */
    readonly within: string
    readonly notice: string
  }[]
  /** Notices of the packages published without a license file, by package name. */
  readonly packages: Readonly<Record<string, string>>
  /**
   * Licenses of the Shiki grammars that tm-grammars found none for, though their projects state
   * one.
   */
  readonly grammars: readonly {
    readonly names: readonly string[]
    readonly license: string
    readonly notice: string
  }[]
}

const text = (file: string) =>
  readFileSync(join(import.meta.dirname, 'licenses', file), 'utf8').trim()

export const supplements: Supplements = {
  copied: [
    {
      name: "The tutor's prompt, adapted from the `teach` skill",
      license: 'MIT',
      source: 'https://github.com/mattpocock/skills',
      within: 'apps/server/src/application/supervisors/session/teach.prompt.md',
      notice: text('teach.txt'),
    },
    {
      name: 'The interface components, adapted from shadcn/ui',
      license: 'MIT',
      source: 'https://github.com/shadcn-ui/ui',
      within: 'packages/ui/src/components/',
      notice: text('shadcn-ui.txt'),
    },
    {
      name: 'The KaTeX fonts',
      license: 'OFL-1.1',
      source: 'https://github.com/KaTeX/katex-fonts',
      within: 'node_modules/katex/dist/fonts/',
      notice: text('katex-fonts.txt'),
    },
  ],
  packages: {
    format: text('format.txt'),
    'rehype-katex': text('remark-math.txt'),
    'remark-math': text('remark-math.txt'),
    standardwebhooks: text('standardwebhooks.txt'),
  },
  grammars: [
    {
      names: ['abap', 'applescript', 'erb', 'logo', 'mipsasm', 'po', 'toml', 'yaml'],
      license: 'TextMate bundle license',
      notice: text('grammars/textmate-bundles.txt'),
    },
    { names: ['hurl'], license: 'MIT', notice: text('grammars/hurl.txt') },
    { names: ['kusto'], license: 'Apache-2.0', notice: text('grammars/kusto.txt') },
    { names: ['matlab'], license: 'BSD-2-Clause', notice: text('grammars/matlab.txt') },
    { names: ['rel'], license: 'MIT', notice: text('grammars/rel.txt') },
    { names: ['sparql', 'turtle'], license: 'Apache-2.0', notice: text('grammars/stardog.txt') },
  ],
}
