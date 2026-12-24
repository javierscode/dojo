/**
 * The app's Iris tokens and base styles, which every `custom` block gets ahead of its own HTML and
 * may override. The bridge sets `dark` on the block's root, as the app sets it on its own.
 */
export const BLOCK_THEME_CSS = `
:root {
  color-scheme: light;
  --font-sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
  --font-serif: ui-serif, "New York", "Iowan Old Style", Georgia, serif;
  --font-mono: ui-monospace, "SF Mono", Menlo, monospace;
  --background: oklch(0.995 0.002 85);
  --foreground: oklch(0.145 0 0);
  --card: oklch(1 0 0);
  --primary: oklch(0.52 0.19 285);
  --primary-foreground: oklch(0.985 0 0);
  --muted: oklch(0.966 0.004 85);
  --muted-foreground: oklch(0.54 0.006 85);
  --border: oklch(0.915 0.005 85);
  --accent: oklch(0.96 0.006 85);
  --radius: 0.75rem;
}
.dark {
  color-scheme: dark;
  --background: oklch(0.17 0.006 285);
  --foreground: oklch(0.985 0 0);
  --card: oklch(0.21 0.008 285);
  --primary: oklch(0.78 0.14 285);
  --primary-foreground: oklch(0.18 0.05 285);
  --muted: oklch(0.24 0.008 285);
  --muted-foreground: oklch(0.71 0.01 285);
  --border: oklch(1 0 0 / 9%);
  --accent: oklch(0.27 0.01 285);
}
*, *::before, *::after { box-sizing: border-box; }
/* The frame takes the body's height, so nothing scrolls inside it, and flow-root keeps the first
   and last margins inside the body that is measured. */
html { overflow: hidden; background: transparent; }
body {
  display: flow-root;
  margin: 0;
  background: transparent;
  color: var(--foreground);
  font: 15px/1.6 var(--font-sans);
  -webkit-font-smoothing: antialiased;
}
code, kbd, pre, samp { font-family: var(--font-mono); font-size: 0.9em; }
button, input, select, textarea { font: inherit; color: inherit; }
a { color: var(--primary); }
::selection { background: color-mix(in srgb, var(--primary) 22%, transparent); }
`;
