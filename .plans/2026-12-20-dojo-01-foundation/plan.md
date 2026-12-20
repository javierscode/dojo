# Plan for the Dojo foundation

## Scope

Dojo becomes a running Electron app. `npm run dev` opens one window with the Iris theme, locked down to Electron's security baseline, showing the main screen's columns and the launcher heading "What do you want to learn?". The sidebar hides with ⌘B and the chat with ⌥⌘B. `npm run package` builds an unsigned `Dojo.app`. Lint, format, typecheck, unit tests and Playwright smoke tests all run from the root, so every later plan builds on a working toolchain.

This is the first of eleven stacked plans. Its branch starts from `docs/dojo-mvp-spec`.

## Out of scope

- IPC between client and server, and every use case: plan 02 (`connect-claude`) adds the transport.
- The launcher's behaviour: locking it, typing a topic, starting a Dojo.
- The Dojo switcher, the chat's content, and the composer.
- The Claude Agent SDK, and bundling its CLI into the `.app`: plan 02.
- Signing, notarization, a dmg and auto-update.

## Constraints

- Shape and processes are as `docs/DESIGN.md` § Shape and § Processes and transport set them: `apps/server` (main and preload), `apps/client` (renderer), `packages/api-schema`, `packages/ui`, all scoped `@dojo/`.
- The code follows the `ts-handbook` skill, with the departures listed in `docs/DESIGN.md` § Departures from the handbook.
- Versions, pinned in the root `package.json`:
  - `electron` 45, `electron-vite` 6.0.0, `vite` 8
  - `typescript` 7.1.2 and `@effect/tsgo` 0.79
  - `effect` 4.2, pinned to the minor (`~4.2.1`)
  - `oxlint` 1.98, and `oxfmt` exactly `0.83.0`
  - `vitest` 5, `@effect/vitest` 4, `happy-dom` 21, `@testing-library/react` 16, `@playwright/test` 1.66
  - `react` 19, `@tanstack/react-router` and `@tanstack/router-plugin` 1, `tailwindcss` and `@tailwindcss/vite` 4.3
  - `shadcn` 4.24, initialised with Base UI (`--base base`), and `@base-ui/react` 1.10
  - `electron-builder` 26
- The root `package.json` has `"main": "./out/main/index.js"` and no `"type": "module"`, so electron-vite emits the sandboxed preload as CommonJS. The preload config also sets `build.externalizeDeps: false`, which electron-vite requires for a sandboxed preload.
- Root scripts, run as `npm run <name>`:
  - `dev`: `electron-vite dev`
  - `build`: `electron-vite build`
  - `typecheck`: `effect-tsgo tsc -b`
  - `lint`: `oxlint`
  - `format:check`: `oxfmt --check`
  - `test`: `vitest run`
  - `smoke`: `npm run build && playwright test --project unpackaged`
  - `smoke:packaged`: `playwright test --project packaged`
  - `package`: build, then `electron-builder --mac dir`
- `userData` is chosen before `app` is ready: `DOJO_USER_DATA` when set, otherwise `<appData>/Dojo Dev` when unpackaged, otherwise Electron's default. Development never touches the learner's Dojos.
- Client code imports Effect by module path (`effect/Schema`), never from the `effect` barrel.
- Theme tokens are the Iris block in `docs/prototypes/ask-selection.html:29-53`, plus `--card-foreground`, `--secondary`, `--secondary-foreground`, `--accent-foreground` and `--sidebar-foreground` from `docs/prototypes/visual-style.html:54-115`. The `@theme inline` mapping is `docs/prototypes/ask-selection.html:17-27`.
- The UI is in English.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Scaffold the workspace and open the window](task-1.md) | — | M | prefactor: every other task runs on this toolchain |
| 2 | [Lock the window down](task-2.md) | 1 | S | security baseline before any server code reaches the renderer |
| 3 | [Lay out the main screen in Iris](task-3.md) | 1 | M | every later view renders inside this shell and theme |
| 4 | [Package Dojo.app](task-4.md) | 1 | S | packaging pitfalls surface while the app is still small |
