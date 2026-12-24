# Scaffold the workspace and open the window

An empty repository becomes an npm-workspaces monorepo that electron-vite builds into a running Electron app. `npm run dev` opens one window titled "Dojo" whose renderer, a React app on TanStack Router with hash history, shows the launcher heading "What do you want to learn?" at `/`. The data folder is chosen before the app is ready, so development and smoke tests never touch the learner's Dojos. Typecheck, lint with the handbook's import boundaries, format check, Vitest and a Playwright smoke test all run from the root.

## Acceptance criteria

Tested through the root npm scripts, Playwright's `_electron.launch` on the built app, and `resolveUserDataPath`.

- [ ] `npm run build` emits the three entries. Example: after it runs, `out/main/index.js`, `out/preload/index.js` and `out/renderer/index.html` exist, and `out/preload/index.js` contains no `import` statement (CommonJS).
- [ ] The built app opens one window on the launcher. Example: `_electron.launch({ args: ["."], env: { ...process.env, DOJO_USER_DATA: tmp } })` gives one window whose title is "Dojo" and whose page has a heading "What do you want to learn?".
- [ ] The window never shrinks below the three columns. Example: in that launch, the window's `getMinimumSize()` returns `[960, 600]`, so the 248px sidebar and the 360px chat leave the lesson room.
- [ ] The smoke run uses the temporary data folder. Example: in that launch, `electronApp.evaluate(({ app }) => app.getPath("userData"))` returns `tmp`.
- [ ] `resolveUserDataPath` picks the data folder. Example: `{ env: { DOJO_USER_DATA: "/x" }, isPackaged: true, appData: "/a" }` gives `"/x"`; `{ env: {}, isPackaged: false, appData: "/a" }` gives `"/a/Dojo Dev"`; `{ env: {}, isPackaged: true, appData: "/a" }` gives `undefined`, which keeps Electron's default.
- [ ] Lint enforces the boundaries. Example: adding `import { query } from "@anthropic-ai/claude-agent-sdk"` to `apps/client/src/main.tsx` makes `npm run lint` exit 1; so does `import * as Effect from "effect"` there, an import of `../../infrastructure/...` from a file under `domain/` or `apps/client/src/ui/`, and an import of `electron` or `node:fs` from a file under `apps/server/src/domain/`. `node:path` stays allowed there.
- [ ] The toolchain is green on the scaffold. Example: `npm run typecheck`, `npm run lint`, `npm run format:check` and `npm test` each exit 0.

## Verification

- `npm run build && ls out/main/index.js out/preload/index.js out/renderer/index.html` covers the build criterion
- `npm run smoke` covers the window, minimum-size and data-folder criteria
- `npm test` covers `resolveUserDataPath`, and the import boundaries through `oxlintrc.test.ts`
- `npm run typecheck && npm run lint && npm run format:check` covers the green toolchain
- Reviewer judgement: add each forbidden import above to a scratch copy of a file, run `npm run lint`, see exit 1, and revert
- Reviewer judgement: `npm run dev` opens the window, and its `userData` ends in `Dojo Dev`

## Constraints

- Every version and script name in the plan's Constraints.
- The root `package.json` declares the workspaces `apps/*` and `packages/*`, has `"main": "./out/main/index.js"` and has no `"type": "module"`.
- `electron.vite.config.ts` at the root builds `main` from `apps/server/src/main.ts` and `preload` from `apps/server/src/preload.ts` through `build.rolldownOptions.input`, and `renderer` with `root: apps/client`. Preload sets `build.externalizeDeps: false`.
- In dev, main loads `process.env.ELECTRON_RENDERER_URL`; built, it loads `out/renderer/index.html` with `loadFile`.
- The TanStack Router Vite plugin (`tanstackRouter({ target: "react", autoCodeSplitting: true, routesDirectory, generatedRouteTree })`, with absolute paths) comes before `@vitejs/plugin-react`, and the router uses `createHashHistory()`. Route files under `apps/client/src/routes/` skip `*.test.tsx`.
- `.oxlintrc.json` has `no-restricted-imports` overrides:
  - `apps/client/**`: `@anthropic-ai/claude-agent-sdk`, `@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`, `electron`, `node:*` with its subpaths such as `node:fs/promises`, and the bare `effect` barrel are forbidden.
  - `packages/api-schema/**`: the bare `effect` barrel is forbidden.
  - `**/domain/**`: imports matching `**/application/**` or `**/infrastructure/**` are forbidden, and so are `electron` and `node:*` except `node:path`.
  - `**/application/**`: imports matching `**/infrastructure/**` are forbidden.
  - `apps/client/**/ui/**`: imports matching `**/infrastructure/**` are forbidden.
  - oxlint applies only the last matching override of a rule, so the client's `domain/`, `application/` and `ui/` overrides repeat the `apps/client/**` list.
- `oxfmt` is pinned to exactly `0.83.0`.
- Vitest runs two projects from one root `vitest.config.ts`: `server` (node environment, `apps/server/**/*.test.ts`, `packages/api-schema/**/*.test.ts`) and `client` (happy-dom, `apps/client/**/*.test.{ts,tsx}`).
- Smoke tests are Playwright files `smoke/*.smoke.ts` with `playwright.config.ts` at the root, so Vitest never picks them up. Each launch passes `...process.env` (Playwright's `env` replaces the environment) and a fresh temporary `DOJO_USER_DATA`.

## Interfaces

- Produces `resolveUserDataPath(input: { env: Record<string, string | undefined>; isPackaged: boolean; appData: string }): string | undefined` in `apps/server/src/infrastructure/electron/user-data-path.ts`, for `task-4`.
- Produces the `smoke/` harness: a `launchApp(options?: { env?: Record<string, string> }): Promise<{ app: ElectronApplication; window: Page; userData: string }>` helper in `smoke/launch-app.ts`, for `task-2` and `task-4`.
- Produces `apps/client/src/routes/__root.tsx` as the client's composition root, and `apps/client/src/routes/index.tsx` as the launcher page, for `task-3`.
- Produces `createMainWindow()` in `apps/server/src/infrastructure/electron/main-window.ts`, which builds the `BrowserWindow`, for `task-2` and `task-3`.

## Reading context

- `docs/DESIGN.md:5-18` shows the workspace shape and the electron-vite entries.
- `docs/DESIGN.md:233-262` shows the tooling table and the libraries outside the handbook's stack.
- `docs/DESIGN.md:264-267` shows the `dev` and `package` scripts' intent.
- `.claude/skills/ts-handbook/SKILL.md` shows the layers, folder map and naming rules the scaffold lays out.
- `.claude/skills/ts-handbook/references/frontend.md` § Bundle size shows the import-by-module-path rule the lint override enforces.

## Files affected

- `package.json`, `package-lock.json`, `.gitignore`
- `tsconfig.base.json`, `tsconfig.json`
- `electron.vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`
- `.oxlintrc.json`, `oxlintrc.test.ts`, `.oxfmtrc.json`
- `apps/server/package.json`, `apps/server/tsconfig.json`
- `apps/server/src/main.ts`, `apps/server/src/preload.ts`
- `apps/server/src/infrastructure/electron/user-data-path.ts`, `apps/server/src/infrastructure/electron/user-data-path.test.ts`
- `apps/server/src/infrastructure/electron/main-window.ts`
- `apps/client/package.json`, `apps/client/tsconfig.json`, `apps/client/index.html`
- `apps/client/src/main.tsx`, `apps/client/src/routeTree.gen.ts`
- `apps/client/src/routes/__root.tsx`, `apps/client/src/routes/index.tsx`
- `packages/api-schema/package.json`, `packages/api-schema/tsconfig.json`, `packages/api-schema/src/index.ts`
- `packages/ui/package.json`, `packages/ui/tsconfig.json`
- `smoke/launch-app.ts`, `smoke/app.smoke.ts`

## Blocked by

none
