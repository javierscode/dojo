# Lock the window down

The window runs with Electron's security baseline, so nothing the renderer loads, whether a lesson's Markdown or a fetched page, can reach Node or the file system. The renderer runs isolated and sandboxed, the built page carries a strict Content Security Policy in a `<meta>` tag, the window never navigates away from the app, and `window.open` never opens an Electron window: `http` and `https` links open in the system browser, and every other URL is dropped.

## Acceptance criteria

Tested through Playwright's `_electron.launch` on the built app, with `shell.openExternal` replaced in main, through `electronApp.evaluate`, by a function that records its calls.

- [ ] The renderer has no Node. Example: in the window, `typeof require` and `typeof process` both evaluate to `"undefined"`.
- [ ] The built page carries the strict CSP. Example: `document.querySelector('meta[http-equiv="Content-Security-Policy"]').content` equals `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-src dojo-block:; object-src 'none'; base-uri 'none'; form-action 'none'`.
- [ ] The CSP blocks an injected inline script. Example: appending `<script>window.__ran = true</script>` to the body leaves `window.__ran` undefined.
- [ ] Navigation is blocked. Example: evaluating `location.href = "https://example.com"` leaves the page's URL unchanged and opens no window.
- [ ] `window.open` hands web links to the system browser. Example: `window.open("https://example.com")` opens no new window, and the recorder holds `["https://example.com/"]`.
- [ ] Other schemes go nowhere. Example: `window.open("file:///etc/passwd")` and `window.open("javascript:alert(1)")` open no window, and the recorder stays empty.

## Verification

- `npm run smoke` covers every criterion
- Reviewer judgement: with `npm run dev`, the app still loads and HMR still works under the relaxed dev policy

## Constraints

- `webPreferences`: `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, and `preload` pointing at the built `out/preload/index.js`.
- The production CSP string is exactly the one in the second criterion. It lives in a `<meta http-equiv="Content-Security-Policy">` tag in `apps/client/index.html`, because Electron cannot send a header for a page loaded from `file://`.
- In dev only, a Vite `transformIndexHtml` hook in `electron.vite.config.ts` relaxes the tag to what Vite's HMR needs: `'unsafe-inline'` in `script-src`, and the dev server's `http:` and `ws:` origins in `connect-src`. The built `out/renderer/index.html` keeps the strict string.
- Navigation: `webContents.on("will-navigate", (event) => event.preventDefault())`, except a dev-server reload when `ELECTRON_RENDERER_URL` is set.
- New windows: `setWindowOpenHandler` returns `{ action: "deny" }` for every URL, and calls `shell.openExternal(url)` only when the URL's protocol is `http:` or `https:`.
- The preload does nothing yet. Plan 02 adds `window.dojo`.

## Interfaces

- Consumes `createMainWindow()` from `apps/server/src/infrastructure/electron/main-window.ts`, from `task-1`.
- Consumes `launchApp()` from `smoke/launch-app.ts`, from `task-1`.

## Reading context

- `docs/DESIGN.md:215-220` shows the security baseline this task applies.
- `docs/DESIGN.md:173-186` shows why `custom` blocks will need `frame-src dojo-block:` and why the app's CSP stays strict.

## Files affected

- `apps/server/src/infrastructure/electron/main-window.ts`
- `apps/client/index.html`
- `electron.vite.config.ts`
- `smoke/security.smoke.ts`

## Blocked by

task-1
