import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { extractFile, listPackage } from '@electron/asar'

import type { Supplements } from './supplements.ts'

/** A piece of third-party code the app ships. */
export interface Component {
  readonly kind: 'proprietary' | 'copied' | 'package' | 'highlighting'
  readonly name: string
  readonly license: string
  readonly source?: string | undefined
  readonly notice: string
}

interface PackagedApp {
  /** The repository's root, with its `node_modules` and the `out/third-party` a build leaves. */
  readonly root: string
  readonly asar: string
  readonly supplements: Supplements
}

/**
 * Lists the third-party code in the app's bundles and in its asar, with the notices of each piece.
 * Throws when one has no license or is under the GPL, naming every such piece.
 */
export async function collectComponents(app: PackagedApp): Promise<readonly Component[]> {
  const problems: string[] = []
  const bundled = bundledFiles(app.root)

  const packages = new Map<string, Component>()
  for (const pkg of [...bundledPackages(app.root, bundled, problems), ...asarPackages(app.asar)]) {
    const { name, version, license } = pkg.manifest
    const id = `${name} ${version}`
    if (packages.has(id)) continue

    const texts = pkg.licenseTexts.length > 0 ? pkg.licenseTexts : [app.supplements.packages[name]]
    if (texts[0] === undefined) {
      problems.push(`${id} has no license file: add its license to supplements.ts`)
      continue
    }
    packages.set(id, {
      kind: name.startsWith('@anthropic-ai/claude-agent-sdk') ? 'proprietary' : 'package',
      name: id,
      license,
      notice: [...texts, ...pkg.legalComments].map((text) => text?.trim()).join('\n\n'),
    })
  }

  const copied = app.supplements.copied.map(({ within, ...component }): Component => {
    if (!bundled.some((file) => file.startsWith(within))) {
      problems.push(`${component.name}: no bundled file is in ${within}, so update supplements.ts`)
    }
    return { kind: 'copied', ...component }
  })
  const highlighting = [
    ...(await shikiFiles(app, bundled, problems, {
      kind: 'grammar',
      shiki: '@shikijs/langs',
      origin: 'tm-grammars',
    })),
    ...(await shikiFiles(app, bundled, problems, {
      kind: 'theme',
      shiki: '@shikijs/themes',
      origin: 'tm-themes',
    })),
  ]

  const components = [...copied, ...packages.values(), ...highlighting]
  for (const { name, license } of components) {
    if (/^(A|L)?GPL|^GNU/.test(license)) problems.push(`${name} is under the ${license} license`)
  }

  if (problems.length > 0) {
    throw new Error(`Third-party code the app can't ship as it is:\n- ${problems.join('\n- ')}`)
  }
  return components
}

function bundledFiles(root: string): readonly string[] {
  const files = ['main', 'preload', 'renderer'].flatMap((bundle): string[] =>
    JSON.parse(readFileSync(join(root, `out/third-party/${bundle}.json`), 'utf8')),
  )
  return [...new Set(files)]
}

interface Package {
  readonly manifest: { readonly name: string; readonly version: string; readonly license: string }
  readonly licenseTexts: readonly string[]
  readonly legalComments: readonly string[]
}

function bundledPackages(
  root: string,
  bundled: readonly string[],
  problems: string[],
): readonly Package[] {
  const filesByFolder = new Map<string, string[]>()
  for (const file of bundled) {
    const folder = packageFolder(file) ?? buildToolFolder(root, file)
    if (folder !== undefined) {
      filesByFolder.set(folder, [...(filesByFolder.get(folder) ?? []), file])
    } else if (!existsSync(join(root, file))) {
      problems.push(`${file} is in a bundle, but comes from no known package`)
    }
  }

  return [...filesByFolder].map(([folder, files]) => {
    const read = (file: string) => readFileSync(join(root, folder, file), 'utf8')
    const licenseTexts = readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(join(root, folder).length + 1))
      .filter(isLicenseFile)
      .sort()
      .map(read)
      .map(withoutViteDependencies)
    return {
      manifest: readManifest(read('package.json')),
      licenseTexts,
      legalComments: legalComments(
        files
          .filter((file) => /\.([cm]?js|css)$/.test(file) && existsSync(join(root, file)))
          .map((file) => readFileSync(join(root, file), 'utf8')),
        licenseTexts.join('\n'),
      ),
    }
  })
}

function asarPackages(asar: string): readonly Package[] {
  const files = listPackage(asar, { isPack: false }).map((file) => file.slice(1))
  return files
    .filter((file) => packageFolder(file) === file.replace(/\/package\.json$/, ''))
    .filter((file) => file.endsWith('/package.json'))
    .map((manifest) => {
      const folder = manifest.slice(0, -'package.json'.length)
      const read = (file: string) => extractFile(asar, file).toString('utf8')
      return {
        manifest: readManifest(read(manifest)),
        licenseTexts: files
          .filter((file) => file.startsWith(folder) && isLicenseFile(file.slice(folder.length)))
          .map(read),
        // These packages ship as published, with the comments in their files.
        legalComments: [],
      }
    })
}

/** The folder of the installed package a file belongs to, such as `node_modules/@scope/name`. */
const packageFolder = (file: string) => /^(?:.*\/)?node_modules\/(?:@[^/]+\/)?[^/]+/.exec(file)?.[0]

// Vite and Rolldown add helpers of their own to a bundle, named after the tool: `vite/preload-helper.js`.
function buildToolFolder(root: string, file: string): string | undefined {
  const tool = /^(vite|rolldown)\//.exec(file)?.[1]
  if (tool === undefined) return undefined
  return ['node_modules/vite/node_modules', 'node_modules']
    .map((folder) => `${folder}/${tool}`)
    .find((folder) => existsSync(join(root, folder)))
}

function readManifest(json: string): Package['manifest'] {
  const { name, version, license, licenses } = JSON.parse(json)
  const stated: string = license ?? licenses?.[0]?.type ?? 'see below'
  return { name, version, license: stated.startsWith('SEE LICENSE IN') ? 'see below' : stated }
}

const isLicenseFile = (file: string) =>
  !file.includes('node_modules/') &&
  /(^|\/)(un)?(licen[cs]es?|copying|copyright|notices?|third[-_ ]?party[-_ ]?\w+)([-_.][\w-]+)*$/i.test(
    file,
  ) &&
  !/\.([cm]?[jt]sx?|map|json)$/i.test(file)

// Vite's license file goes on with the licenses of what Vite itself bundles, which Dojo doesn't ship.
const withoutViteDependencies = (license: string) =>
  license.replace(/^# Licenses of bundled dependencies\n[\s\S]*/m, '')

/** The comments that credit code a package took from elsewhere, which minifying removes. */
function legalComments(sources: readonly string[], license: string): readonly string[] {
  const comments = sources
    .flatMap((source) => source.match(/\/\*[\s\S]*?\*\/|(?:^[ \t]*\/\/.*\n?)+/gm) ?? [])
    .filter(
      (comment) => copyrightLine.test(comment) || /under (the )?\w+ licen[cs]e/i.test(comment),
    )
    .map((comment) =>
      comment.replace(/^[ \t]*(\/\*+!?|\*+\/|\*|\/\/)?[ \t]?|[ \t]*\*+\/$/gm, '').trim(),
    )
    .filter((comment) => {
      const copyright = copyrightLine.exec(comment)?.[0]
      return copyright === undefined || !license.includes(copyright)
    })
  return [...new Set(comments)]
}

const copyrightLine = /Copyright (\([cC]\) |© )?[\dA-Z].*/

/** The grammars or themes Shiki took from other projects, which its own license file doesn't credit. */
async function shikiFiles(
  { root, supplements }: PackagedApp,
  bundled: readonly string[],
  problems: string[],
  { kind, shiki, origin }: { kind: 'grammar' | 'theme'; shiki: string; origin: string },
): Promise<readonly Component[]> {
  const folder = `node_modules/${shiki}/dist/`
  const names = bundled
    .filter((file) => file.startsWith(folder))
    .map((file) => file.slice(folder.length).replace(/\.mjs$/, ''))
  if (names.length === 0) return []

  const read = (file: string) => readFileSync(join(root, 'node_modules', file), 'utf8')
  const expected = JSON.parse(read(`${shiki}/package.json`)).devDependencies[origin].replace(
    '^',
    '',
  )
  const installed = JSON.parse(read(`${origin}/package.json`)).version
  if (installed !== expected) {
    problems.push(
      `${shiki} is built from ${origin} ${expected}, not ${installed}: install that one`,
    )
    return []
  }

  const notices = parseNotices(read(`${origin}/NOTICE`))
  const {
    grammars = [],
    injections = [],
    themes = [],
  } = await import(pathToFileURL(join(root, 'node_modules', origin, 'index.js')).href)
  const sources = new Map<string, string | undefined>(
    [...grammars, ...injections, ...themes].map(({ name, source }) => [name, source]),
  )

  return names.flatMap((file): readonly Component[] => {
    const name = `Shiki ${kind} ${file}`
    const source = sources.get(file)
    const stated =
      notices.find(({ names }) => names.includes(file)) ??
      (kind === 'grammar'
        ? supplements.grammars.find(({ names }) => names.includes(file))
        : undefined)
    if (stated !== undefined) {
      const { license, notice } = stated
      return [{ kind: 'highlighting', name, license, source, notice }]
    }
    // Without a source, it's a file that tm-grammars wrote itself.
    if (sources.has(file) && source === undefined) {
      const notice = read(`${origin}/LICENSE`).trim()
      return [{ kind: 'highlighting', name, license: 'MIT', notice }]
    }
    problems.push(`${name} states no license: ${source}`)
    return []
  })
}

function parseNotices(text: string) {
  const headers = [...text.matchAll(/^=+\nFiles: +(.+)\nLicense: +.+\nSPDX: +(.+)\n-+\n/gm)]
  return headers.map((header, index) => ({
    names: header[1]!.split(', ').map((file) => file.replace(/\.json$/, '')),
    license: header[2] === 'NOASSERTION' ? 'see below' : header[2]!,
    notice: text.slice(header.index + header[0].length, headers[index + 1]?.index).trim(),
  }))
}
