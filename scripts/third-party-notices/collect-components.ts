import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { extractFile, listPackage } from '@electron/asar'

import { leftOutGrammars } from './leave-out-grammars.plugin.ts'
import type { Supplements } from './supplements.ts'

/** A piece of third-party code the app ships. */
export interface Component {
  readonly kind: 'proprietary' | 'copied' | 'package' | 'grammar'
  readonly name: string
  readonly license: string
  readonly notice: string
}

interface PackagedApp {
  /** The repository's root, with its `node_modules` and the `out` folder of a build. */
  readonly root: string
  readonly asar: string
  readonly supplements: Supplements
}

/**
 * Lists the third-party code in the app's bundles and in its asar, with the notices of each piece.
 * Throws when one has no license or is under the GPL, or when the renderer holds a grammar that
 * Dojo leaves out, naming every such piece.
 */
export async function collectComponents(app: PackagedApp): Promise<readonly Component[]> {
  const { root, asar, supplements } = app
  const packages = new Map(
    [
      ...bundledPackages(root),
      ...supplements.unlisted.map((name) => installedPackage(root, name)),
      ...asarPackages(asar),
    ].map(({ name, version, license, notice }): [string, Component] => [
      `${name} ${version}`,
      {
        kind: name.startsWith('@anthropic-ai/claude-agent-sdk') ? 'proprietary' : 'package',
        name: `${name} ${version}`,
        license: (license ?? 'see below').replace(/^SEE LICENSE IN .*/, 'see below'),
        notice: notice || (supplements.packages[name] ?? ''),
      },
    ]),
  )
  const components = [
    ...supplements.copied.map((copied): Component => ({ kind: 'copied', ...copied })),
    ...packages.values(),
    ...(await grammars(app)),
  ]

  const problems = [
    ...components.filter(({ notice }) => notice === '').map(({ name }) => `${name} has no license`),
    ...components.filter(isUnderGpl).map(({ name }) => `${name} is under a GPL license`),
    ...leakedGrammars(asar).map((name) => `${name} is a grammar the app should leave out`),
  ]
  if (problems.length > 0) {
    throw new Error(`Third-party code the app can't ship as it is:\n- ${problems.join('\n- ')}`)
  }
  return components
}

function isUnderGpl({ license, notice }: Component): boolean {
  if (license === 'see below') {
    return /^[ \t#]*GNU ((LESSER|LIBRARY|AFFERO) )?GENERAL PUBLIC LICENSE[ \t]*$/m.test(notice)
  }
  const options = license.includes(' AND ') ? [license] : license.split(' OR ')
  return options.every((option) => /\b[AL]?GPL|^GNU/.test(option))
}

function leakedGrammars(asar: string): readonly string[] {
  const files = listPackage(asar, { isPack: false }).map((file) => file.slice(1))
  return [...leftOutGrammars].filter((name) => {
    // One that only some imports still reach comes in its own chunk, beside the empty one.
    const chunks = files.filter((file) =>
      new RegExp(`^out/renderer/assets/${name}-[\\w-]{8}\\.js$`).test(file),
    )
    // The empty grammars take under 300 bytes, and the smallest real one over 3,000.
    return chunks.length === 0 || chunks.some((chunk) => extractFile(asar, chunk).length > 1000)
  })
}

interface Package {
  readonly name: string
  readonly version: string
  readonly license?: string | undefined
  readonly notice: string
}

/** The packages in the lists that Vite writes beside each bundle, as `build.license` asks. */
function bundledPackages(root: string): readonly Package[] {
  return ['main', 'preload', 'renderer'].flatMap((bundle) => {
    const listed: { name: string; version: string; identifier?: string; text?: string }[] =
      JSON.parse(readFileSync(join(root, 'out', bundle, 'licenses.json'), 'utf8'))
    return listed.map(({ name, version, identifier, text = '' }) => {
      // Vite takes one license file, and leaves out the notices of the code a package copied.
      const thirdParty = installedFiles(root, name).filter((file) => /^third.?party/i.test(file))
      const notices = thirdParty.map((file) => readInstalled(root, `${name}/${file}`))
      return { name, version, license: identifier, notice: text && joined([text, ...notices]) }
    })
  })
}

function installedPackage(root: string, folder: string): Package {
  const { name, version, license } = JSON.parse(readInstalled(root, `${folder}/package.json`))
  const notice = noticeOf(installedFiles(root, folder), (file) =>
    // Vite's file goes on with the licenses of what Vite itself bundles, which Dojo doesn't ship.
    readInstalled(root, `${folder}/${file}`).replace(
      /^# Licenses of bundled dependencies\n[\s\S]*/m,
      '',
    ),
  )
  return { name, version, license, notice }
}

function asarPackages(asar: string): readonly Package[] {
  const files = listPackage(asar, { isPack: false }).map((file) => file.slice(1))
  const read = (file: string) => extractFile(asar, file).toString('utf8')
  return files
    .filter((file) => /(^|\/)node_modules\/(@[^/]+\/)?[^/]+\/package\.json$/.test(file))
    .map((manifest) => {
      const { name, version, license } = JSON.parse(read(manifest))
      const folder = manifest.slice(0, -'package.json'.length)
      const own = files.filter((file) => file.startsWith(folder))
      const notice = noticeOf(
        own.map((file) => file.slice(folder.length)),
        (file) => read(`${folder}${file}`),
      )
      return { name, version, license, notice }
    })
}

/** The grammars Shiki took from other projects, which its own license file doesn't credit. */
async function grammars({ root, supplements }: PackagedApp): Promise<readonly Component[]> {
  const built = JSON.parse(readInstalled(root, '@shikijs/langs/package.json')).devDependencies[
    'tm-grammars'
  ].replace('^', '')
  const installed = JSON.parse(readInstalled(root, 'tm-grammars/package.json')).version
  if (installed !== built) {
    throw new Error(`Shiki is built from tm-grammars ${built}, not ${installed}: install that one`)
  }

  const known = [
    ...parseNotices(readInstalled(root, 'tm-grammars/NOTICE')),
    ...supplements.grammars,
  ]
  const { grammars, injections }: Record<string, { name: string; source?: string }[]> =
    await import(pathToFileURL(join(root, 'node_modules/tm-grammars/index.js')).href)
  return [...grammars!, ...injections!]
    .filter(({ name }) => !leftOutGrammars.has(name))
    .map(({ name, source }) => {
      // Without a source, it's a file that tm-grammars wrote itself.
      const own = { license: 'MIT', notice: readInstalled(root, 'tm-grammars/LICENSE') }
      const { license, notice } =
        known.find(({ names }) => names.includes(name)) ??
        (source === undefined ? own : { license: 'see below', notice: '' })
      return { kind: 'grammar', name: `${name}: ${source ?? 'tm-grammars'}`, license, notice }
    })
}

function parseNotices(text: string): Supplements['grammars'] {
  const headers = [...text.matchAll(/^=+\nFiles: +(.+)\nLicense: +.+\nSPDX: +(.+)\n-+\n/gm)]
  return headers.map((header, index) => ({
    names: header[1]!.split(', ').map((file) => file.replace(/\.json$/, '')),
    license: header[2] === 'NOASSERTION' ? 'see below' : header[2]!,
    notice: text.slice(header.index + header[0].length, headers[index + 1]?.index).trim(),
  }))
}

const installedFiles = (root: string, name: string) => {
  const folder = join(root, 'node_modules', name)
  return existsSync(folder) ? readdirSync(folder) : []
}

const readInstalled = (root: string, file: string) =>
  readFileSync(join(root, 'node_modules', file), 'utf8').trim()

/** The texts of a package's license files, or none when they only cover code it copied. */
const noticeOf = (files: readonly string[], read: (file: string) => string) =>
  files.some((file) => /^(un)?(licen[cs]e|copying)[^/]*$/i.test(file))
    ? joined(files.filter(isLicenseFile).map(read))
    : ''

const isLicenseFile = (file: string) =>
  !file.includes('node_modules/') &&
  /(^|\/)(un)?(licen[cs]e|copying|notice|third.?party)[^/]*$/i.test(file) &&
  !/\.([cm]?[jt]s|map)$/.test(file)

const joined = (texts: readonly string[]) => texts.map((text) => text.trim()).join('\n\n')
