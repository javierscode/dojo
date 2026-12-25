import { cn } from '@dojo/ui/lib/utils'
import { useEffect, useMemo, useState } from 'react'
import type { HighlighterCore } from 'shiki/core'
import type { bundledLanguages as BundledLanguages } from 'shiki/langs'

export type CodeHighlighterProps = { code: string; language: string; className?: string }

/**
 * Code highlighted by Shiki in Catppuccin Latte and Mocha, which follow the app's theme; plain
 * until the highlighter and the language load, and highlighted as it renders from then on.
 */
export function CodeHighlighter({ code, language, className }: CodeHighlighterProps) {
  const [loaded, setLoaded] = useState<string | null>(null)
  const ready = loaded === language || isReady(language)
  useEffect(() => {
    if (ready) return
    let current = true
    prepare(language).then(
      () => {
        if (current) setLoaded(language)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [language, ready])
  const html = useMemo(() => (ready ? highlight(code, language) : null), [ready, code, language])
  const classes = cn(CODE, className)
  if (html === null)
    return (
      <pre className={classes}>
        <code>{code}</code>
      </pre>
    )
  return (
    // Shiki escapes the code, and its markup holds only spans and their colours.
    <div className={classes} dangerouslySetInnerHTML={{ __html: html }} />
  )
}

/** How a fence's language reads in a block's head: "rust" as "Rust". */
export function languageName(language: string): string {
  return language === 'text' ? 'Text' : language.charAt(0).toUpperCase() + language.slice(1)
}

const CODE = cn(
  'overflow-auto px-4 py-3.5 font-mono text-[13px] leading-[1.65]',
  '[&_.shiki_span]:text-(--shiki-light) dark:[&_.shiki_span]:text-(--shiki-dark) [&_pre]:!bg-transparent',
)

const THEMES = { light: 'catppuccin-latte', dark: 'catppuccin-mocha' } as const

type Shiki = { core: HighlighterCore; languages: typeof BundledLanguages }

let loading: Promise<Shiki> | undefined
// Once loaded, code highlights as it renders, so an editor never shows a frame of plain text.
let shiki: Shiki | undefined

// Shiki and each language load on first use. The JavaScript regex engine spares the app's CSP
// the WebAssembly that Oniguruma would need.
function load(): Promise<Shiki> {
  loading ??= Promise.all([
    import('shiki/core'),
    import('shiki/engine/javascript'),
    import('shiki/themes/catppuccin-latte.mjs'),
    import('shiki/themes/catppuccin-mocha.mjs'),
    import('shiki/langs'),
  ]).then(
    async ([
      { createHighlighterCore },
      { createJavaScriptRegexEngine },
      { default: latte },
      { default: mocha },
      { bundledLanguages },
    ]) => {
      shiki = {
        core: await createHighlighterCore({
          themes: [latte, mocha],
          langs: [],
          engine: createJavaScriptRegexEngine(),
        }),
        languages: bundledLanguages,
      }
      return shiki
    },
  )
  return loading
}

async function prepare(language: string): Promise<void> {
  const { core, languages } = await load()
  if (Object.hasOwn(languages, language) && !core.getLoadedLanguages().includes(language))
    await core.loadLanguage(languages[language as keyof typeof languages])
}

function isReady(language: string): boolean {
  return (
    shiki !== undefined &&
    (!Object.hasOwn(shiki.languages, language) ||
      shiki.core.getLoadedLanguages().includes(language))
  )
}

function highlight(code: string, language: string): string | null {
  if (shiki === undefined || !isReady(language)) return null
  return shiki.core.codeToHtml(code, {
    lang: Object.hasOwn(shiki.languages, language) ? language : 'text',
    themes: THEMES,
    defaultColor: false,
  })
}
