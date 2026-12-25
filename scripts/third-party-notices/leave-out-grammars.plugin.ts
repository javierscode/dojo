import type { Plugin } from 'vite'

// Shiki's grammars come from many projects. Dojo leaves out those under the GPL or the LGPL, whose
// terms could reach the app that includes them, and those whose authors state no license.
export const leftOutGrammars = new Set([
  'ada',
  'ahk2',
  'dax',
  'dream-maker',
  'glsl',
  'gnuplot',
  'nginx',
  'org',
  'racket',
  'tcl',
  'v',
])

/** Bundles an empty grammar in place of each one Dojo can't ship, so its code shows as plain text. */
export function leaveOutGrammars(): Plugin {
  return {
    name: 'dojo:leave-out-grammars',
    apply: 'build',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      const name = /^(?:@shikijs\/langs|\.)\/([\w-]+)(?:\.mjs)?$/.exec(source)?.[1]
      if (name === undefined || !leftOutGrammars.has(name)) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return resolved?.id.includes('/@shikijs/langs/dist/') ? `${emptyGrammar}${name}` : null
    },
    load(id) {
      if (!id.startsWith(emptyGrammar)) return null
      // Shiki won't load a language that embeds a missing one, as C++ does with GLSL.
      const name = id.slice(emptyGrammar.length)
      return `export default [{ name: '${name}', scopeName: 'source.${name}', patterns: [] }]`
    },
  }
}

const emptyGrammar = '\0dojo:empty-grammar/'
