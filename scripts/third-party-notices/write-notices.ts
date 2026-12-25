import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { collectComponents, type Component } from './collect-components.ts'
import { supplements } from './supplements.ts'

// Writes THIRD-PARTY-NOTICES.txt into a packaged app's Resources folder:
//
//   node --experimental-strip-types write-notices.ts <Resources folder>
const resources = process.argv[2]
if (resources === undefined) throw new Error('Pass the Resources folder of a packaged app.')

const components = await collectComponents({
  root: resolve(import.meta.dirname, '../..'),
  asar: join(resources, 'app.asar'),
  supplements,
})

const notices = `THIRD-PARTY NOTICES

Dojo is published under the MIT License. It includes the work of others listed in this file, each
under the license given with it.

The notices of Electron and Chromium are beside this file, in LICENSE.electron.txt and
LICENSES.chromium.html.

${section('proprietary', 'PROPRIETARY SOFTWARE: the Claude Agent SDK belongs to Anthropic, and is not open source')}
${section('copied', 'ADAPTED CODE, THEMES AND FONTS')}
${section('package', 'PACKAGES')}
${section('grammar', 'GRAMMARS that Shiki took from other projects to highlight code')}`

writeFileSync(join(resources, 'THIRD-PARTY-NOTICES.txt'), notices)
console.log(`  • wrote THIRD-PARTY-NOTICES.txt  components=${components.length}`)

/** Components with the same notice share one copy of it. */
function section(kind: Component['kind'], heading: string): string {
  const groups = new Map<string, string[]>()
  for (const { name, license, notice } of components.filter((each) => each.kind === kind)) {
    const terms = `License: ${license}\n${'-'.repeat(80)}\n${notice}\n`
    groups.set(terms, [...(groups.get(terms) ?? []), name])
  }
  const rendered = [...groups].map(
    ([terms, names]) => `${'='.repeat(80)}\n${names.join('\n')}\n\n${terms}`,
  )
  return [`${'#'.repeat(80)}\n${heading}\n`, ...rendered].join('\n')
}
