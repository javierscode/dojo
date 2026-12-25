import type { Component } from './collect-components.ts'

const sections: readonly { kind: Component['kind']; heading: string; introduction: string }[] = [
  {
    kind: 'proprietary',
    heading: 'PROPRIETARY SOFTWARE',
    introduction:
      'Dojo talks to Claude through the Claude Agent SDK. It belongs to Anthropic, is not open source,\nand is subject to its own terms.',
  },
  {
    kind: 'copied',
    heading: 'ADAPTED CODE AND FONTS',
    introduction:
      "Work by others that is part of Dojo's own files, and the fonts it draws math with.",
  },
  { kind: 'package', heading: 'PACKAGES', introduction: 'The npm packages in the app.' },
  {
    kind: 'highlighting',
    heading: 'SYNTAX HIGHLIGHTING',
    introduction: 'The grammars and themes that Shiki, listed above, took from other projects.',
  },
  {
    kind: 'unlicensed',
    heading: 'WITHOUT A STATED LICENSE',
    introduction: 'Files whose own projects state no license.',
  },
]

const introduction = `THIRD-PARTY NOTICES

Dojo is published under the MIT License. It includes the work of others listed in this file, each
under the license given with it.

The notices of Electron and Chromium are beside this file, in LICENSE.electron.txt and
LICENSES.chromium.html.
`

/** Renders the notices as plain text. Components with the same notice share one copy of it. */
export function renderNotices(components: readonly Component[]): string {
  const rendered = sections.flatMap(({ kind, heading, introduction }) => {
    const inSection = components.filter((component) => component.kind === kind)
    if (inSection.length === 0) return []
    return [`${'#'.repeat(80)}\n${heading}\n\n${introduction}\n`, ...inSectionByNotice(inSection)]
  })
  return [introduction, ...rendered].join('\n')
}

function inSectionByNotice(components: readonly Component[]): readonly string[] {
  const groups = new Map<string, Component[]>()
  for (const component of components) {
    const key = `${component.license}\n${component.notice}`
    groups.set(key, [...(groups.get(key) ?? []), component])
  }
  return [...groups.values()].map((group) => {
    const names = group.map(({ name, source }) =>
      source === undefined ? name : `${name}: ${source}`,
    )
    const { license, notice } = group[0]!
    return `${'='.repeat(80)}\n${names.join('\n')}\n\nLicense: ${license}\n${'-'.repeat(80)}\n${notice}\n`
  })
}
