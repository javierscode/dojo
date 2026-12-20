# Connect with an API key

The learner picks "API key", pastes a key and presses "Check key". Main checks the key against Anthropic, stores it encrypted on this Mac, and puts it in use. The card says "The key works. Saved encrypted on this Mac.", and on first run "Continue" closes the panel and unlocks the launcher. In Settings, switching from the Claude Code login to a key that passes says "Switched to your API key. Your tutor uses it from its next turn.". A key that fails changes nothing and says "The key didn't work. Check it and try again." Choosing "API key" again when a key is already stored re-checks that key and applies it.

## Acceptance criteria

Tested through the `saveApiKey` and `useConnection` controllers with the provider fake (`in-memory-provider`, seeded with check results) and the connection fake, through page tests of `/`, and through the Claude adapter's live test under `DOJO_LIVE_TESTS=1`.

- [ ] A key that passes is stored and put in use. Example: `saveApiKeyController({ key: "sk-ant-good" })`, with the provider fake answering `"passed"`, gives `{ status: 200, body: { inUse: "api-key", hasApiKey: true } }`, and the connection store holds `inUse: Some("api-key")` and `apiKey: Some(Redacted("sk-ant-good"))`.
- [ ] A key that fails changes nothing. Example: `{ key: "sk-ant-bad" }`, with the fake answering `"invalid-key"`, gives `{ status: 422, body: { _tag: "InvalidApiKey" } }`, and the store is unchanged.
- [ ] An empty key is rejected before any check. Example: `{ key: "" }` gives `{ status: 400, body: { _tag: "InvalidRequest" } }`, and the provider fake received no check.
- [ ] Re-applying a stored key re-checks it. Example: `useConnectionController({ method: "api-key" })`, with a stored key and the fake answering `"passed"`, gives `{ status: 200, body: { inUse: "api-key", hasApiKey: true } }`; with no stored key it gives `{ status: 422, body: { _tag: "NoApiKey" } }`.
- [ ] First run: a key that passes enables Continue, which unlocks the launcher. Example: selecting "API key", typing "sk-ant-good" and pressing "Check key" shows "The key works. Saved encrypted on this Mac." and enables "Continue"; pressing it removes the region "Connect Claude" and enables the launcher's textbox.
- [ ] A failing key shows why and keeps Continue disabled. Example: typing "sk-ant-bad" and pressing "Check key" shows "The key didn't work. Check it and try again.", and "Continue" stays disabled.
- [ ] Switching in Settings applies on pass. Example: with `inUse: "claude-code"`, Settings open, checking "sk-ant-good" on the "API key" card moves "In use" to that card and shows "Switched to your API key. Your tutor uses it from its next turn."; checking "sk-ant-bad" leaves "In use" on "Claude Code login".
- [ ] "Check key" needs a key. Example: with the field empty, "Check key" is disabled.
- [ ] Live: Anthropic rejects a made-up key. Example: with `DOJO_LIVE_TESTS=1`, the Claude adapter's `checkConnection({ method: "api-key", apiKey: Redacted.make("sk-ant-invalid-0000") })` gives `"invalid-key"`.

## Verification

- `npm test` covers every criterion but the live one
- `DOJO_LIVE_TESTS=1 npm test -- claude-provider` covers the live criterion
- Reviewer judgement: with a real key in `npm run dev`, `connection.json` holds a base64 `apiKey` that is not the key in clear

## Constraints

- The plan's Constraints on `connection.json`, `safeStorage`'s async calls, `@anthropic-ai/sdk` `models.list()` and the provider port.
- A 401 from `models.list()` is `"invalid-key"`. Any other failure is `InfrastructureException`, which the controller answers with 500.
- The key travels from the renderer to main once, in the `connection.saveApiKey` request. No response carries it, and it is never logged.
- The API key form is a TanStack Form hook, `use-api-key.form.ts`, validating with the client port's `SaveApiKeyInput` schema.
- "Get a key in the Anthropic Console" links to `https://console.anthropic.com/settings/keys` and opens in the system browser.
- The `ProviderRepository` conformance suite gets its first case here: `checkConnection` returns one of the three `ConnectionCheck` values. It always runs against the fake, and against the Claude adapter only with `DOJO_LIVE_TESTS=1`.

## Interfaces

- Consumes `ConnectionRepository`, `Connection`, `ApiKey` and `ConnectionMethod`, from `task-1`.
- Consumes `SettingsPanel`, its card slots, and `useSetSettingsPanel()`, from `task-2`.
- Produces `ProviderRepository` in `apps/server/src/domain/repositories/provider.repository.ts`, with `checkConnection(credentials: Credentials): Effect<ConnectionCheck, InfrastructureException>`, for `task-4` and plan 03, which adds `open`.
- Produces `claude-provider.repository.ts` and `in-memory-provider.repository.ts` in `apps/server/src/infrastructure/repositories/provider/`. The fake's store records every `checkConnection` call, and a test seeds the answer per method. For `task-4` and plan 03.
- Produces `provider.repository.conformance.ts`, for `task-4` and plan 03.
- Produces the request DTOs `Api.SaveApiKeyRequestDto` (`{ key: string }`) and `Api.UseConnectionRequestDto` (`{ method: "claude-code" | "api-key" }`), and the error DTOs `Api.InvalidApiKeyErrorDto` and `Api.NoApiKeyErrorDto`.
- Produces the client mutations `useSaveApiKey()` and `useApplyConnection()`, which invalidate `["connection"]`, for `task-4`.

## Reading context

- `docs/prototypes/first-run.html:200-235` shows the API key card, its check, and the `canContinue` rule.
- `docs/prototypes/first-run.html:306-318` shows the "Switched to your …" line and where Continue sits.
- `docs/DESIGN.md:113-131` shows the provider port this task starts.
- `docs/DESIGN.md:222-231` shows the provider testing rules: the fake always, Claude only on demand.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/domain/value-objects/credentials.vo.ts`
- `apps/server/src/application/use-cases/connection/save-api-key.use-case.ts`, `use-connection.use-case.ts`
- `apps/server/src/application/exceptions/connection/invalid-api-key.exception.ts`, `no-api-key.exception.ts`
- `apps/server/src/infrastructure/controllers/connection/save-api-key.controller.ts`, `use-connection.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/connection.routes.ts`, `connection.routes.test.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `in-memory-provider.repository.ts`, `in-memory-provider.repository.test.ts`, `provider.repository.conformance.ts`
- `apps/server/src/infrastructure/app.layer.ts`, `apps/server/src/main.ts`
- `packages/api-schema/src/dtos/connection/save-api-key-request.dto.ts`, `use-connection-request.dto.ts`, `invalid-api-key-error.dto.ts`, `no-api-key-error.dto.ts`, and `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/connection.repository.ts`, `apps/client/src/domain/exceptions/invalid-api-key.exception.ts`, `no-api-key.exception.ts`
- `apps/client/src/infrastructure/repositories/connection/ipc-connection.repository.ts`, `in-memory-connection.repository.ts`, `connection.repository.conformance.ts`
- `apps/client/src/application/mutations/connection/use-save-api-key.mutation.ts`, `use-apply-connection.mutation.ts`
- `apps/client/src/application/forms/connection/use-api-key.form.ts`
- `apps/client/src/ui/components/settings/ApiKeyCard.tsx`, `apps/client/src/ui/components/settings/SettingsPanel.tsx`
- `apps/client/src/routes/index.test.tsx`
- `package.json`, `package-lock.json`

## Blocked by

task-2
