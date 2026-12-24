# Package Dojo.app

`npm run package` builds the app and turns it into a local `Dojo.app` that the learner drops into `/Applications`. The app is unsigned, carries an ad hoc signature, and has no dmg, notarization or auto-update. Packaged, it keeps Electron's default data folder, `~/Library/Application Support/Dojo`. A packaged smoke run launches the `.app` itself.

## Acceptance criteria

Tested through `npm run package`, `codesign`, and Playwright's `_electron.launch` with `executablePath` pointing into the `.app`.

- [ ] Packaging produces the `.app` and nothing else. Example: after `npm run package`, `dist/mac-arm64/Dojo.app` exists (`dist/mac/Dojo.app` on Intel), and `dist/` holds no `.dmg` and no `.zip`.
- [ ] The `.app` carries an ad hoc signature. Example: `codesign -dv dist/mac-*/Dojo.app` prints `Signature=adhoc`.
- [ ] The packaged app opens on the launcher. Example: `npm run smoke:packaged` launches `dist/mac-*/Dojo.app/Contents/MacOS/Dojo` with a temporary `DOJO_USER_DATA`, and its window shows the heading "What do you want to learn?".
- [ ] The packaged app ships only the built output. Example: `npx @electron/asar list dist/mac-*/Dojo.app/Contents/Resources/app.asar` lists `out/` and `package.json`, and no `apps/`, `packages/` or `docs/`.

## Verification

- `npm run package && ls -d dist/mac*/Dojo.app && ! ls dist/*.dmg dist/*.zip 2>/dev/null` covers the first criterion
- `codesign -dv dist/mac*/Dojo.app 2>&1 | grep "Signature=adhoc"` covers the signature
- `npm run smoke:packaged` covers the packaged launch
- `npx @electron/asar list dist/mac*/Dojo.app/Contents/Resources/app.asar | grep -E "^/(apps|packages|docs)/" ; test $? -eq 1` covers the contents
- Reviewer judgement: the `.app` copied to `/Applications` opens from Finder

## Constraints

- `electron-builder.yml` at the root:
  - `appId: dev.dojo.app`, `productName: Dojo`
  - `directories.output: dist`
  - `files: ["out/**", "package.json"]`
  - `mac.target: dir`, `mac.identity: "-"`, `mac.hardenedRuntime: false`
  - no `publish`, no `dmg`, no notarization
- Workspace packages (`@dojo/*`) are `devDependencies` of the root, so electron-vite bundles them instead of electron-builder copying them as symlinks. Only packages main must load at runtime stay in the root `dependencies`.
- `npm run smoke:packaged` runs `playwright test --project packaged`. The `packaged` project in `playwright.config.ts` launches with `executablePath`, and the default project keeps launching the built `out/` with `args: ["."]`.
- `resolveUserDataPath` returns `undefined` when packaged and `DOJO_USER_DATA` is unset, so Electron's default stands.

## Interfaces

- Consumes `resolveUserDataPath()` from `apps/server/src/infrastructure/electron/user-data-path.ts`, from `task-1`.
- Consumes `launchApp()` from `smoke/launch-app.ts`, from `task-1`. This task adds an `executablePath` option to it.
- Produces `electron-builder.yml`, which plan 02's `task-4` extends with `asarUnpack` for the Claude CLI binary.

## Reading context

- `docs/DESIGN.md:264-267` shows what `npm run package` builds and what it leaves out.
- `docs/SPEC.md:19-26` shows that signing and distribution are out of the MVP.

## Files affected

- `electron-builder.yml`
- `package.json`
- `playwright.config.ts`
- `smoke/launch-app.ts`, `smoke/app.smoke.ts`
- `.gitignore`

## Blocked by

task-1
