# Connect with the Claude Code login

The learner picks "Claude Code login", and main looks for an existing Claude Code login on this Mac by opening a probe session of the Agent SDK, isolated from the learner's own settings and from any API key in the environment. When it finds one, the card says "Found on this Mac" and the login goes into use: on first run "Continue" unlocks the launcher, and in Settings "In use" moves to the card with "Switched to your Claude Code login. Your tutor uses it from its next turn.". When it finds none, the card says how to sign in and offers "Check again", and nothing changes. The check works the same from the packaged `Dojo.app`, which runs the Claude CLI unpacked from its asar.

## Acceptance criteria

Tested through the `checkClaudeCodeLogin` and `useConnection` controllers with the provider and connection fakes, through page tests of `/`, and through the Claude adapter's live test under `DOJO_LIVE_TESTS=1`.

- [ ] A login on this Mac is found. Example: `checkClaudeCodeLoginController({})`, with the provider fake answering `"passed"` for `{ method: "claude-code" }`, gives `{ status: 200, body: { found: true } }`.
- [ ] No login is reported without changing anything. Example: with the fake answering `"no-login"`, it gives `{ status: 200, body: { found: false } }`, and the connection store is unchanged.
- [ ] Applying the login puts it in use. Example: `useConnectionController({ method: "claude-code" })` gives `{ status: 200, body: { inUse: "claude-code", hasApiKey: false } }`, and the store holds `inUse: Some("claude-code")`. A stored API key stays stored.
- [ ] First run: a found login enables Continue. Example: selecting "Claude Code login" with the fake answering `"passed"` shows "Found on this Mac" and enables "Continue"; pressing it unlocks the launcher.
- [ ] First run: no login keeps the panel locked. Example: with `"no-login"`, the card shows "No Claude Code login on this Mac. Open Terminal, run `claude` and sign in, then check again." and a "Check again" button, and "Continue" stays disabled; pressing "Check again" after the fake turns to `"passed"` shows "Found on this Mac".
- [ ] Switching in Settings applies on pass. Example: with `inUse: "api-key"`, Settings open, selecting "Claude Code login" with `"passed"` moves "In use" to it and shows "Switched to your Claude Code login. Your tutor uses it from its next turn."; with `"no-login"`, "In use" stays on "API key".
- [ ] Live: the probe finds the login on a Mac signed in to Claude Code. Example: with `DOJO_LIVE_TESTS=1`, and `ANTHROPIC_API_KEY` set in the test's shell, `checkConnection({ method: "claude-code" })` gives `"passed"`, because the probe's `env` drops the key.

## Verification

- `npm test` covers every criterion but the live one
- `DOJO_LIVE_TESTS=1 npm test -- claude-provider` covers the live criterion
- Reviewer judgement: `npm run package`, then the `.app` opened from Finder, signed in to Claude Code, shows "Found on this Mac"
- Reviewer judgement: `ls dist/mac*/Dojo.app/Contents/Resources/app.asar.unpacked/node_modules/@anthropic-ai/claude-agent-sdk-darwin-*/` lists the `claude` binary

## Constraints

- The plan's Constraints on the probe: `settingSources: []`, an `env` built from `process.env` without `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN`, `initializationResult().account`, and only `tokenSource: "none"` counting as no login.
- The probe's prompt is an `AsyncIterable` that never yields, so it reads the account without starting a turn. The probe is closed with `close()` once read, in a finalizer, so a failed check never leaves a CLI running.
- The probe gives up after 20 s with `InfrastructureException`.
- `electron-builder.yml` adds `asarUnpack: ["node_modules/@anthropic-ai/claude-agent-sdk-*/**"]`. Packaged, the adapter passes `pathToClaudeCodeExecutable` resolved inside `app.asar.unpacked`; unpackaged, it lets the SDK resolve its optional dependency.
- `useConnection({ method: "claude-code" })` applies the method without probing again. The client calls it only after `checkClaudeCodeLogin` answers `found: true`.
- The Claude adapter's docstring records the terms note in the plan's Constraints.

## Interfaces

- Consumes `ProviderRepository.checkConnection`, the Claude adapter, the provider fake and the conformance suite, from `task-3`.
- Consumes `useConnection` (server use case and controller) and the client's `useApplyConnection()`, from `task-3`.
- Consumes `SettingsPanel` and its card slots, from `task-2`.
- Consumes `electron-builder.yml`, from plan 01's `task-4`.
- Produces `Api.ClaudeCodeLoginDto` (`{ found: boolean }`) and the client mutation `useCheckClaudeCodeLogin()`, for plan 04's Reconnect.
- Produces `resolveClaudeExecutable(input: { isPackaged: boolean; resourcesPath: string; arch: string }): string | undefined` in `apps/server/src/infrastructure/repositories/provider/claude-executable.ts`, for plan 03's sessions.

## Reading context

- `docs/prototypes/first-run.html:210-226` shows the login card and "Found on this Mac".
- `docs/SPEC.md:52-54` shows the auth and isolation rules.
- `docs/DESIGN.md:281-287` shows the open question this task answers for the login: record the answer in that section.

## Files affected

- `apps/server/src/application/use-cases/connection/check-claude-code-login.use-case.ts`
- `apps/server/src/infrastructure/controllers/connection/check-claude-code-login.controller.ts`, `check-claude-code-login.controller.test.ts`
- `apps/server/src/infrastructure/routes/connection.routes.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `claude-executable.ts`, `claude-executable.test.ts`
- `packages/api-schema/src/dtos/connection/claude-code-login.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/connection.repository.ts`
- `apps/client/src/infrastructure/repositories/connection/ipc-connection.repository.ts`, `in-memory-connection.repository.ts`, `connection.repository.conformance.ts`
- `apps/client/src/application/mutations/connection/use-check-claude-code-login.mutation.ts`
- `apps/client/src/ui/components/settings/ClaudeCodeLoginCard.tsx`, `apps/client/src/ui/components/settings/SettingsPanel.tsx`
- `apps/client/src/routes/index.test.tsx`
- `electron-builder.yml`
- `docs/DESIGN.md`

## Blocked by

task-3
