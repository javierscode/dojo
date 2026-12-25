import { createHighlighterCore, type LanguageRegistration } from 'shiki/core'
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript'
import theme from 'shiki/themes/catppuccin-latte.mjs'
import { build, type Rolldown } from 'vite'
import { describe, expect, it } from 'vitest'

import { leaveOutGrammars } from './leave-out-grammars.plugin.ts'

describe('leaveOutGrammars', () => {
  describe('given a grammar Dojo leaves out', () => {
    it('should show its code as plain text', async () => {
      // Given
      const nginx = await bundledGrammar('nginx')

      // When
      const colours = await coloursOf('server { listen 80; }', 'nginx', nginx)

      // Then
      expect(colours).toEqual(1)
    })
  })

  describe('given a grammar that embeds one Dojo leaves out', () => {
    it('should still highlight it', async () => {
      // Given
      const cpp = await bundledGrammar('cpp')

      // When
      const colours = await coloursOf('int main() { return 0; }', 'cpp', cpp)

      // Then
      expect(colours).toBeGreaterThan(1)
    })
  })
})

async function bundledGrammar(name: string): Promise<LanguageRegistration[]> {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [leaveOutGrammars()],
    build: {
      write: false,
      rolldownOptions: { input: `@shikijs/langs/${name}`, preserveEntrySignatures: 'strict' },
    },
  })
  const [chunk] = (result as Rolldown.RolldownOutput).output
  return (await import(`data:text/javascript,${encodeURIComponent(chunk.code)}`)).default
}

async function coloursOf(code: string, lang: string, grammar: LanguageRegistration[]) {
  const highlighter = await createHighlighterCore({
    themes: [theme],
    langs: [grammar],
    engine: createJavaScriptRegexEngine(),
  })
  const html = highlighter.codeToHtml(code, {
    lang,
    theme: 'catppuccin-latte',
    // Past half a second Shiki leaves a line plain, and C++ takes that long on a busy machine.
    tokenizeTimeLimit: 0,
  })
  return new Set([...html.matchAll(/<span style="color:(#\w+)"/g)].map(([, colour]) => colour)).size
}
