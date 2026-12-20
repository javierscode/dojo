# Plan for connecting Claude

## Scope

On first launch Dojo opens on a locked launcher ("Connect Claude first", "No model yet") with the Settings panel docked beside it and no way to close it. The learner picks "Claude Code login" or "API key", and Continue unlocks the launcher once that check passes. Later, ⌘,, Dojo › Settings… or Esc open and close the panel, which marks the connection "In use" and switches to the other one as soon as its check passes, with no Save. An API key is checked against Anthropic and stored encrypted, and the Claude Code login is detected through a probe session of the Agent SDK, from `npm run dev` and from the packaged `Dojo.app` alike. Underneath, this plan lays the IPC transport every later plan uses: the preload's `invoke` and `subscribe`, the server's `IpcRegistry` and runtime, the client's `ipc-` adapters, and the `ClientEventRepository` push.

This is the second of eleven stacked plans. Its branch starts from plan 01's (`foundation`).

## Out of scope

- The model chip's content beyond "No model yet", and the model and effort menu: plan 04 (`session-control`).
- Opening a session with the connection, and resuming live sessions with new credentials: plans 03 and 04.
- Reconnect after an auth failure in a session: plan 04.
- Starting a Dojo from the unlocked launcher: plan 03.

## Constraints

- Transport, as `docs/DESIGN.md:32-37` sets it:
  - The preload exposes exactly `window.dojo = { invoke(channel, body): Promise<{ status: number; body: unknown }>, subscribe(topic, handler): () => void }`.
  - It accepts only the channels and topics `@dojo/api-schema` declares, and rejects any other without sending an IPC message.
  - Channels in this plan: `connection.get`, `connection.checkClaudeCodeLogin`, `connection.saveApiKey`, `connection.use`. Topic in this plan: `app`.
  - Every channel is named `<aggregate>.<useCase>`.
- Controllers take `unknown` and return `{ status, body }`, with every failure mapped and `E = never`. Routes register channels on the `IpcRegistry` and run controllers through the app's `ManagedRuntime`.
- The client's `ipc-` adapters send through one private `send`, with a 10 s timeout and 2 retries with exponential backoff (200 ms base), on `InfrastructureException` only. The Claude Code check uses a 30 s timeout.
- `<userData>/connection.json` is `{ "version": 1, "inUse": "claude-code" | "api-key" | null, "apiKey": "<base64 ciphertext>" | null }`.
  - It is written to a temporary name and renamed.
  - Decoding fails on any other `version`.
  - The key is encrypted with `safeStorage.encryptStringAsync` and decrypted with `safeStorage.decryptStringAsync`, never with the deprecated synchronous calls.
- The connection response DTO is `{ inUse: "claude-code" | "api-key" | null, hasApiKey: boolean }`. The key never leaves main.
- The provider port gains `checkConnection(credentials: Credentials): Effect<ConnectionCheck, InfrastructureException>`:
  - `Credentials` is `{ method: "api-key"; apiKey: Redacted<ApiKey> } | { method: "claude-code" }`.
  - `ConnectionCheck` is `"passed" | "invalid-key" | "no-login"`.
- An API key is checked with `models.list()` from `@anthropic-ai/sdk` 1.23, which is free and answers 401 to a bad key.
- The Claude Code login is checked with a probe `query()` of `@anthropic-ai/claude-agent-sdk` 0.3.353:
  - It passes `settingSources: []` and an `env` without `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN`.
  - It reads `initializationResult().account`, and only `tokenSource: "none"` counts as no login.
- `@anthropic-ai/sdk`, `@anthropic-ai/claude-agent-sdk` and its peer `zod` are root `dependencies`, loaded by main at runtime. oxlint already forbids them in `apps/client`.
- UI strings are the ones in `docs/prototypes/first-run.html`, plus two new ones:
  - "The key didn't work. Check it and try again."
  - "No Claude Code login on this Mac. Open Terminal, run `claude` and sign in, then check again."
- ⌘, is the accelerator of the app menu's Dojo › Settings… item. On macOS a menu accelerator takes the key before the renderer sees it, so the renderer listens for the menu's event, not for the key.
- The Claude Agent SDK's terms ask third-party products not to offer the claude.ai login without Anthropic's approval. Dojo is personal and not distributed, so it keeps the option. Record this in the Claude adapter's docstring.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Serve the connection over IPC](task-1.md) | — | S | prefactor: the transport every later channel uses |
| 2 | [Lock the launcher until Claude is connected](task-2.md) | 1 | M | the panel both connection methods live in |
| 3 | [Connect with an API key](task-3.md) | 2 | M | first call to Anthropic |
| 4 | [Connect with the Claude Code login](task-4.md) | 3 | M | high risk: the Agent SDK and its CLI from the packaged app; extends the provider port task 3 creates |
