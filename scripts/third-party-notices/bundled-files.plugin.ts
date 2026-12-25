import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { isAbsolute, relative, resolve } from 'node:path'

import { preprocessCSS, type Plugin, type ResolvedConfig } from 'vite'

/**
 * Writes the source files a bundle holds to `out/third-party/<bundle>.json` under `root`, from
 * which packaging collects their licenses.
 */
export function recordBundledFiles(root: string, bundle: 'main' | 'preload' | 'renderer'): Plugin {
  let config: ResolvedConfig

  return {
    name: 'dojo:record-bundled-files',
    apply: 'build',
    configResolved(resolved) {
      config = resolved
    },
    async generateBundle(_, output) {
      const files = new Set<string>()
      for (const item of Object.values(output)) {
        if (item.type === 'asset') {
          for (const file of item.originalFileNames) files.add(resolve(config.root, file))
          continue
        }
        for (const [id, { renderedLength }] of Object.entries(item.modules)) {
          if (renderedLength > 0 && !id.startsWith('\0dojo:')) files.add(withoutQuery(id))
        }
      }
      // A stylesheet renders no JavaScript, so its length above says nothing.
      for (const id of [...this.getModuleIds()].map(withoutQuery)) {
        if (!id.endsWith('.css')) continue
        files.add(id)
        for (const imported of await importedStylesheets(id, config)) files.add(imported)
      }

      const folder = resolve(root, 'out/third-party')
      await mkdir(folder, { recursive: true })
      await writeFile(
        resolve(folder, `${bundle}.json`),
        JSON.stringify(
          [...files].map((file) => (isAbsolute(file) ? relative(root, file) : file)).sort(),
          null,
          2,
        ),
      )
    },
  }
}

// Tailwind inlines a stylesheet's imports itself, so the bundler never sees them as modules.
async function importedStylesheets(file: string, config: ResolvedConfig) {
  const { deps } = await preprocessCSS(await readFile(file, 'utf8'), file, config)
  return deps ?? []
}

// Bundlers mark their own modules with a leading null character.
const withoutQuery = (id: string) => id.replace(/^\0/, '').replace(/\?.*$/, '')
