import { writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import { collectComponents, type Component } from './collect-components.ts'
import { renderNotices } from './render-notices.ts'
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
writeFileSync(join(resources, 'THIRD-PARTY-NOTICES.txt'), renderNotices(components))

console.log(`  • wrote THIRD-PARTY-NOTICES.txt  licenses=${countLicenses(components)}`)
for (const { name, source } of components.filter(({ kind }) => kind === 'unlicensed')) {
  console.warn(`  • no license identified  component=${name} source=${source}`)
}

function countLicenses(components: readonly Component[]): string {
  const counts = new Map<string, number>()
  for (const { license } of components) counts.set(license, (counts.get(license) ?? 0) + 1)
  return [...counts]
    .sort(([, a], [, b]) => b - a)
    .map(([license, count]) => `${license} (${count})`)
    .join(', ')
}
