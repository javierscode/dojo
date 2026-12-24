# Lay out the main screen in Iris

The window shows Dojo's main screen in the Iris theme: a `hiddenInset` title bar with room for the traffic lights, a sidebar on the left, the centre column, and a chat column on the right when the screen has one. ⌘B hides and shows the sidebar and ⌥⌘B the chat. A hidden side's show button moves into the centre's title bar: the sidebar's after the traffic lights, the chat's at the right. Every control with a shortcut shows it in its tooltip. The theme follows the system's light or dark appearance. At `/` the shell holds the sidebar and the launcher heading, with no chat column yet.

## Acceptance criteria

Tested through page tests of `/` and component tests of `AppShell` (happy-dom, Testing Library, user events), and through `layout.state.test.ts`.

- [ ] The layout state toggles each side. Example: `toggleSidebar({ sidebar: "shown", chat: "shown" })` gives `{ sidebar: "hidden", chat: "shown" }`, and `toggleChat` on that gives `{ sidebar: "hidden", chat: "hidden" }`.
- [ ] ⌘B hides the sidebar and moves its show button to the title bar. Example: at `/`, pressing ⌘B removes the `navigation` landmark and shows a button named "Show sidebar"; pressing ⌘B again brings the landmark back and removes the button.
- [ ] ⌥⌘B hides the chat. Example: `AppShell` rendered with a chat slot holding "Chat", after ⌥⌘B, no longer shows "Chat" and shows a button named "Show chat"; clicking it shows "Chat" again.
- [ ] The toggle buttons name their shortcut in the tooltip. Example: hovering the sidebar's toggle shows a tooltip with "Hide sidebar" and a `kbd` "⌘B"; with the chat hidden, the "Show chat" tooltip shows "⌥⌘B".
- [ ] The theme follows the system appearance. Example: with `matchMedia("(prefers-color-scheme: dark)").matches` true at load, `<html>` has the class `dark`; a later `change` event to false removes it.
- [ ] The Iris tokens are the ones in the plan's Constraints. Example: `packages/ui/src/styles/globals.css` sets `--primary: oklch(0.52 0.19 285)` under `:root` and `--primary: oklch(0.78 0.14 285)` under `.dark`.

## Verification

- `npm test` covers the state, the shortcuts, the tooltips and the dark class
- `grep -n -- "--primary: oklch(0.52 0.19 285)" packages/ui/src/styles/globals.css` covers the token criterion
- Reviewer judgement: in `npm run dev`, the title bar is 52px with the traffic lights inset, the sidebar's show button sits 84px from the left edge, and hiding both sides leaves the centre at reading width

## Constraints

- shadcn is initialised with Base UI: two `components.json`, one in `apps/client` and one in `packages/ui`, with the same `style`, `iconLibrary` and `baseColor`, and an empty `tailwind.config`. Primitives are added with `shadcn add` from `apps/client`, land in `packages/ui/src/components/`, and keep the names and content the CLI generates.
- `packages/ui/src/styles/globals.css` holds `@import "tailwindcss"`, the `@custom-variant dark`, the `@theme inline` mapping, the Iris tokens for `:root` and `.dark` as the plan's Constraints give them, and the base layer of `docs/prototypes/ask-selection.html:54-61`. The client's stylesheet imports it and adds `@source` for `packages/ui/src`.
- Fonts: `--app-sans`, `--app-serif` and `--app-mono` as in `docs/prototypes/ask-selection.html:30-32`.
- Column widths: sidebar 248px, chat 360px.
- Main creates the window with `titleBarStyle: "hiddenInset"`.
- Tooltips are inverted (foreground background), show the label and a `kbd` chip, open after 450ms, and also open on `:focus-visible`.
- The layout state lives in `apps/client/src/domain/states/layout.state.ts` as a plain-TypeScript union with pure transitions. A selective context in `apps/client/src/application/contexts/layout/layout.context.ts` holds it, and the root route mounts its provider.
- Shortcuts ignore key presses with any modifier beyond the listed ones.

## Interfaces

- Consumes `apps/client/src/routes/__root.tsx` and `apps/client/src/routes/index.tsx` from `task-1`.
- Consumes `createMainWindow()` from `task-1`, to set `titleBarStyle`.
- Produces `AppShell` in `apps/client/src/ui/components/shell/AppShell.tsx`, with `AppShellProps = { sidebar: ReactNode; title?: ReactNode; children: ReactNode; chat?: ReactNode }`, for every later plan's screens.
- Produces `useLayout()` and `useSetLayout()` from `apps/client/src/application/contexts/layout/layout.context.ts`, for plan 10's ⌘L, which reopens a hidden chat.
- Produces the primitives `button`, `tooltip` and `kbd` in `packages/ui/src/components/`, imported as `@dojo/ui/components/<name>`.

## Reading context

- `docs/prototypes/main-screen.html:133-138` shows the decision record for the three columns.
- `docs/prototypes/main-screen.html:62-128` shows the column widths, the title bar and the show buttons' placement.
- `docs/prototypes/ask-selection.html:16-61` shows the token block, the `@theme inline` mapping and the base layer.
- `docs/prototypes/visual-style.html:54-115` shows the five tokens the shared block leaves out.
- `docs/SPEC.md:301-316` shows the main screen and visual style rules.
- `.claude/skills/ts-handbook/references/frontend.md` § Client state shows how the selective context and the state file are written.

## Files affected

- `apps/client/components.json`, `packages/ui/components.json`
- `packages/ui/src/styles/globals.css`, `packages/ui/src/lib/utils.ts`
- `packages/ui/src/components/button.tsx`, `packages/ui/src/components/tooltip.tsx`, `packages/ui/src/components/kbd.tsx`
- `apps/client/src/styles.css`
- `apps/client/src/domain/states/layout.state.ts`, `apps/client/src/domain/states/layout.state.test.ts`
- `apps/client/src/application/contexts/layout/layout.context.ts`
- `apps/client/src/ui/components/shell/AppShell.tsx`, `apps/client/src/ui/components/shell/AppShell.test.tsx`
- `apps/client/src/routes/__root.tsx`, `apps/client/src/routes/index.tsx`, `apps/client/src/routes/index.test.tsx`
- `apps/server/src/infrastructure/electron/main-window.ts`

## Blocked by

task-1
