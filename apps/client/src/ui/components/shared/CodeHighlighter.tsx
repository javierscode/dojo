import { cn } from "@dojo/ui/lib/utils";
import { useEffect, useState } from "react";
import type { HighlighterCore } from "shiki/core";

export type CodeHighlighterProps = { code: string; language: string; className?: string };

/**
 * Code highlighted by Shiki in Catppuccin Latte and Mocha, which follow the app's theme; plain
 * until the highlighter and the language load.
 */
export function CodeHighlighter({ code, language, className }: CodeHighlighterProps) {
  const [highlighted, setHighlighted] = useState<{ source: string; html: string } | null>(null);
  useEffect(() => {
    let current = true;
    highlight(code, language).then(
      (html) => {
        if (current) setHighlighted({ source: `${language}\n${code}`, html });
      },
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [code, language]);
  const classes = cn(CODE, className);
  // A stale highlight of other code would show the wrong text, so it waits as plain code.
  if (highlighted === null || highlighted.source !== `${language}\n${code}`)
    return (
      <pre className={classes}>
        <code>{code}</code>
      </pre>
    );
  return (
    // Shiki escapes the code, and its markup holds only spans and their colours.
    <div className={classes} dangerouslySetInnerHTML={{ __html: highlighted.html }} />
  );
}

/** How a fence's language reads in a block's head: "rust" as "Rust". */
export function languageName(language: string): string {
  return language === "text" ? "Text" : language.charAt(0).toUpperCase() + language.slice(1);
}

const CODE = cn(
  "overflow-auto px-4 py-3.5 font-mono text-[13px] leading-[1.65]",
  "[&_pre]:!bg-transparent [&_.shiki_span]:text-(--shiki-light) dark:[&_.shiki_span]:text-(--shiki-dark)",
);

const THEMES = { light: "catppuccin-latte", dark: "catppuccin-mocha" } as const;

let highlighter: Promise<HighlighterCore> | undefined;

// Shiki and each language load on first use. The JavaScript regex engine spares the app's CSP
// the WebAssembly that Oniguruma would need.
function load(): Promise<HighlighterCore> {
  highlighter ??= Promise.all([
    import("shiki/core"),
    import("shiki/engine/javascript"),
    import("shiki/themes"),
  ]).then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }, { bundledThemes }]) =>
    createHighlighterCore({
      themes: [bundledThemes[THEMES.light], bundledThemes[THEMES.dark]],
      langs: [],
      engine: createJavaScriptRegexEngine(),
    }),
  );
  return highlighter;
}

async function highlight(code: string, language: string): Promise<string> {
  const shiki = await load();
  const { bundledLanguages } = await import("shiki/langs");
  const known = Object.hasOwn(bundledLanguages, language);
  if (known && !shiki.getLoadedLanguages().includes(language))
    await shiki.loadLanguage(bundledLanguages[language as keyof typeof bundledLanguages]);
  return shiki.codeToHtml(code, {
    lang: known ? language : "text",
    themes: THEMES,
    defaultColor: false,
  });
}
