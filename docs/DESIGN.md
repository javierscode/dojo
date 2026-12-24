# Dojo: technical design (v0.1)

How the MVP in [SPEC.md](SPEC.md) is built. The code follows the house rules in the `ts-handbook` skill. This document records only where Dojo fills a gap the handbook leaves, or departs from it, and why. Vocabulary is in [GLOSSARY.md](GLOSSARY.md).

## Shape

An npm workspace in the handbook's monorepo shape. Each Electron process is one of the handbook's apps:

```
apps/server          the main process: the backend, on Effect
apps/client          the renderer: the frontend, on React
packages/api-schema  the DTOs and the VOs both apps share
packages/ui          the shadcn primitives
```

- Packages are scoped `@dojo/`. npm hoists every dependency to the root `node_modules`, so the client could still resolve a package it doesn't declare, such as the Agent SDK. oxlint's `no-restricted-imports` (see Tooling) is what keeps server-only packages out of `apps/client`.
- Inside an app, no import climbs with `../`: it starts from `@/`, the app's own `src`. Imports from the file's own folder or below may stay relative, with `./`. oxlint enforces it. `packages/api-schema` keeps relative imports: the apps typecheck its source with their own `paths`, where `@/` would point at the app.
- `apps/server/src/preload.ts` is an entry file beside `main.ts`.
- [electron-vite](https://electron-vite.org) builds the three entries from one `electron.vite.config.ts` at the root: `main` from `apps/server/src/main.ts`, `preload` from `apps/server/src/preload.ts` and `renderer` from `apps/client`. It gives renderer HMR and restarts main on change.

## Processes and transport

```
Electron main process ─────────────────────────────────────┐
│ apps/server runtime (Effect)                             │
│   IPC routes ◀──── invoke ────┐                          │
│   ClientEvent adapter ── send ─┼──▶ renderer: apps/client │
│   MCP routes (127.0.0.1) ◀── HTTP + token ── Claude CLI  │
└──────────────────────────────────────────────── spawns ──┘
```

- **One process for the backend.** The server runs inside Electron's main process. The Agent SDK already runs the Claude Code CLI as a child process, so the part most likely to crash or hang is out of main anyway.
- **IPC between client and server.** The preload exposes exactly two functions on `window.dojo`:
  - `invoke(channel, body): Promise<{ status, body }>`
  - `subscribe(topic, handler): () => void`
- **Server side.** Controllers stay as the handbook writes them: `unknown` in, `{ status, body }` out, every failure mapped. `infrastructure/routes/<agg>.routes.ts` registers each channel on an `IpcRegistry`, whose production adapter wraps `ipcMain.handle`, and runs the controller through the app's `ManagedRuntime`.
- **Client side.** Each port's adapter is `infrastructure/repositories/<agg>/ipc-<concept>.repository.ts`, the handbook's HTTP adapter with `invoke` in place of `fetch`. Its private `send` keeps the timeout and the retry on `InfrastructureException` only.
- **Push.** The server reaches the client through the `ClientEventRepository` port, whose adapter calls `webContents.send`. Event DTOs live in `packages/api-schema`. Every event and every snapshot a query reads carries the Dojo's `seq`, so a client can drop an event it already has.

Rejected:

- **A separate server process on WebSocket, as T3 Code does.** T3 Code needs it because one server serves the web, mobile and remote clients. Dojo has none of these, and the port it opens is reachable from `custom` blocks and fetched pages.
- **Loopback HTTP in main.** It has the same open port, without the isolation.
- **Effect RPC.** Every declaration in `effect/rpc` is `@stability unstable` in Effect 4.2, and the handbook allows only stable APIs.

## Server

### Aggregates and ports

| Aggregate | Lives in | Port | Written by |
|---|---|---|---|
| `Dojo` | the folder name and `.dojo/dojo.json` | `DojoRepository` | app |
| `LessonFile` | `lessons/NNNN-*.md`, as raw text | `LessonFileRepository` | agent; read-only here |
| `LessonProgress` | `.dojo/lessons/NNNN-*.json` | `LessonProgressRepository` | app |
| `Mission` | `MISSION.md` | `MissionRepository` | agent; read-only here |
| `Resources` | `RESOURCES.md` | `ResourcesRepository` | agent; read-only here |
| `LearningRecord` | `learning-records/` | `LearningRecordRepository` | agent; read-only here |
| `Reference` | `reference/` | `ReferenceRepository` | agent; read-only here |
| `Transcript` | `.dojo/sessions/<id>.jsonl` | `TranscriptRepository` | app, append-only |
| `Connection` | `<userData>/connection.json`, the key encrypted with `safeStorage.encryptStringAsync` | `ConnectionRepository` | app |
| — | the Claude Agent SDK | `ProviderRepository` | — |
| — | the renderer | `ClientEventRepository` | — |
| — | the app's local MCP server | `McpServerRepository` | — |

- **A lesson is two aggregates**, one per file, because each file has one writer. `LessonFile` loads even when it is an invalid draft, which is what the live draft and `publish_lesson` need. `LessonProgress` carries the app's rules: `answer()`, `answerQuiz()`, `finish()` and `withFeedback()`, each failing with a domain exception when the lesson is already finished. A use case that needs both halves loads both: publishing keeps answers by block `id`, and finishing builds the payload from the blocks that hold answers.
- **File-system adapters** are `fs-<concept>.repository.ts` on `node:fs/promises`. Effect's `FileSystem` and `Path` are `@stability unstable` in 4.2. The app writes a JSON file to a temporary name and renames it, so a quit mid-write never corrupts it. `dojo.json` and each progress file carry `version: 1`, and decoding fails on any other version.
- **Each fake** is `in-memory-<concept>.repository.ts`. The file-system conformance suites run against a fresh temporary directory.

### Domain services

- **`lesson-parser.service.ts`** turns a lesson's text into its blocks, or into issues that each carry a line and a message. It uses `remark-parse`, `remark-frontmatter` and `yaml`, so fences nested in a longer outer fence follow CommonMark, and every issue points at its line. `parseDraft(partialText)` returns only the blocks whose fence has closed.
- **One contract service per Dojo file**: `mission-contract`, `resources-contract` and `learning-record-contract`. The `PostToolUse` hook and the Dojo views use the same checks.
- **`phase.service.ts`** derives the phase from the Dojo and its lessons' progress.
- **`path-policy.service.ts`** decides whether a tool may touch a path: reads only inside the Dojo, and writes inside it except under `.dojo/`.

Domain services may import pure parsing libraries (remark, yaml), which do no I/O. That is a departure from the handbook, which lists only the API schema's VOs as domain imports.

### Use cases

Grouped by aggregate. Each has its controller and its route: an IPC route, or an MCP route for the three app tools.

- **dojo:** `createDojo`, `listDojos`, `archiveDojo`, `restoreDojo`, `setModelAndEffort`
- **lesson:** `getLesson`, `answerBlock`, `answerQuiz`, `saveBlockState`, `finishLesson`, `startNextLesson`; and through MCP, `proposeLesson`, `publishLesson`, `giveFeedback`
- **session:** `sendMessage`, `deleteQueuedMessage`, `stopTurn`, `retryTurn`, `getTranscript`
- **files:** `getMission`, `getResources`, `listLearningRecords`, `listReferences`, `getReference`
- **connection:** `getConnection`, `checkClaudeCodeLogin`, `saveApiKey`, `useConnection`, `listModels`

A quiz is corrected on the server. `answerQuiz` records the pick and returns whether it was right. The lesson DTO leaves out `correct` and the explanations until the quiz is won or out of attempts.

### The session supervisor

A new role, `application/supervisors/<agg>/<name>.supervisor.ts`. Dojo has one: `application/supervisors/session/session.supervisor.ts`. It owns the state that outlives a request, which no handbook role can hold, because use cases run once.

- **Construction.** It is a `Context.Service`, built by a scoped `Layer`. Its state is a `Ref` holding one live session per Dojo:
  - the `ProviderSession` handle and the `Scope` it lives in;
  - the queue of messages sent while the tutor works;
  - the turn;
  - the draft being written;
  - the `seq`;
  - the fiber that consumes the session's events.
- **For each event, the consuming fiber:**
  - appends it to the transcript;
  - updates the turn and the draft (a `FileWriteProgress` under `lessons/` goes through `parseDraft`);
  - re-reads a Dojo file after a `FileWritten`;
  - publishes the result through `ClientEventRepository`.
- **Calls.** Use cases call the supervisor as they call a port. The supervisor calls ports and domain services, never a use case.
- **The rules it holds:**
  - The queue goes to the tutor when its turn ends, as one user message: one turn.
  - Stop interrupts the turn, and the queue goes at once.
  - A failed turn closes the session's scope and holds the queue. The next turn the learner starts takes it along: "Try again" sends the nudge, then the queue; a new message goes after the queue.
  - A send or a retry with no session open reopens it by its native id, with the stored model, effort and connection. The transcript carries on: it is the same conversation.
  - A turn never starts on an outdated session: it is closed and resumed on the provider's new version first. Nor does a choice of model reach one: the session that takes its place starts with it.
  - A session whose events end mid-turn without a result has crashed: the turn ends as a `crash` failure.
  - `startNextLesson` fails with `TutorStillWorkingException` during the tutor's turn.
  - Archiving closes the Dojo's scope, which stops the turn and the CLI.
- **Quit.** Main asks the supervisor how many tutors are working and confirms with the learner. It then disposes the runtime, which closes every scope. Each session's finalizer appends "Stopped when Dojo quit" to its transcript when a turn was cut. A queue left over stays in the transcript, and the next launch reads it back with the session: it goes with the next turn the learner starts.
- **Tests.** It is tested through the use cases, with fakes and `TestClock`.

### The provider port

```ts
interface ProviderRepository {
  listModels: (credentials: Credentials) => Effect<ReadonlyArray<ModelInfo>, InfrastructureException>
  checkConnection: (credentials: Credentials) => Effect<ConnectionCheck, InfrastructureException>
  open: (spec: SessionSpec) => Effect<ProviderSession, InfrastructureException, Scope>
}

interface ProviderSession {
  nativeId: Effect<SessionNativeId, InfrastructureException>   // resolves once the CLI names the session
  events: Stream<ProviderEvent, InfrastructureException>
  send: (message: TutorMessage) => Effect<void, InfrastructureException>
  interrupt: Effect<void, InfrastructureException>
  setModel: (model: ModelId) => Effect<void, InfrastructureException>
  setEffort: (effort: Option<Effort>) => Effect<void, InfrastructureException>   // None means the model default
  outdated: Effect<boolean>   // a session opened now would run on another version of the provider
}
```

- **`open` returns a handle tied to a `Scope`.** That departs from the handbook's "a port returns entities". A session is a resource, and closing its scope stops the turn and the CLI however the caller exits: archive, quit, failure or interruption.
- **`SessionSpec`** carries:
  - the Dojo folder as `cwd`;
  - the native id to resume, or the history to inject;
  - the model and the effort;
  - the system prompt;
  - the credentials;
  - the MCP URL and token;
  - the sandbox as data (the root, and `.dojo/` as read-only);
  - `validateWrite(path, content)`, which the adapter calls from `PostToolUse`.
- **`ProviderEvent`** is a union:
  - `SessionStarted`, `TextDelta`;
  - `ToolActivity`, with a plain-words label;
  - `FileWriteProgress`, with the path and the partial content;
  - `FileWritten`;
  - `TurnEnded`, whose reason is `completed`, `interrupted` or `failed` with a kind (`auth`, `usage-limit`, `connection`, `crash`), a message, and a retry time when there is one.
- **The Claude adapter** is `claude-provider.repository.ts`. It runs `query()` in streaming-input mode, so `send` feeds a queue, with these options:
  - `settingSources: []`;
  - `strictMcpConfig: true`, so the login's claude.ai connectors stay out;
  - the allowed tools, and no `Bash`;
  - `includePartialMessages`;
  - `effort`;
  - an explicit `env` with the credentials;
  - the hooks;
  - the app's MCP server over HTTP, with the token in a header.

  It maps `interrupt`, `setModel` and `setEffort` onto `interrupt()`, `setModel()` and `applyFlagSettings({ effortLevel })`. `FileWriteProgress` comes from the `Write` call's streamed input: an incremental reader pulls the `content` string out of the partial JSON. A hook's deny reaches the agent as a `tool_result` with `is_error: true` and the content `PreToolUse:<tool> hook error: <reason>`. An interrupted turn ends with the user message `[Request interrupted by user]` and a `result` of subtype `error_during_execution`, with `is_error: true` and `terminal_reason: "aborted_streaming"`.
- **The fake** is `in-memory-provider.repository.ts`, and it is a script. A test seeds the events each session will emit, and reads from its store what each session received.

### The MCP server

- `infrastructure/routes/mcp.routes.ts` is the only file that imports `@modelcontextprotocol/sdk` and `node:http`.
- It uses the SDK's low-level `Server` with `StreamableHTTPServerTransport` on a `node:http` server bound to `127.0.0.1`, on a random port, shared by every session.
- Each session gets its own bearer token, which maps to its Dojo. `McpServerRepository.connect(dojoId)` hands it out inside the session's scope: it works from when the session opens until it closes.
- `tools/list` builds each tool's input schema from its request DTO with `Schema.toJsonSchemaDocument`, which is stable in Effect 4.2, so the tools are not written in zod as well.
- `tools/call` decodes with the DTO and runs the controller and the use case. The result's text carries every validation issue with its line, so the agent fixes the file and calls again.

Rejected:

- **`effect/ai/McpServer`, which T3 Code uses.** Its declarations are all `@stability unstable`.
- **A hand-written MCP server.** It would mean following each protocol version by hand.

### `custom` blocks

- **Where the HTML comes from.** Main registers the `dojo-block` scheme as `standard` and `secure`, and serves each block with `protocol.handle` at `dojo-block://<dojoId>/<lesson>/<blockId>`. It serves only blocks of existing lessons, and a draft's closed blocks from the supervisor.
- **What it serves.** The response is the app's theme CSS, the block's start, the bridge script and the block's HTML, with the block's own CSP:

  ```
  default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https:;
  style-src 'unsafe-inline' https:; img-src https: data: blob:;
  font-src https: data:; connect-src https:
  ```

- **Why not `srcdoc`.** An `srcdoc` iframe inherits its parent's CSP. The app's strict CSP would block the block's scripts and CDNs, and loosening it would expose the renderer, which holds the bridge to the server.
- **The iframe.** It is `sandbox="allow-scripts"` without `allow-same-origin`, so its origin is opaque.
- **The bridge.** It speaks `postMessage`. The client sends `init` with `answer`, `state`, `readOnly` and the theme. The block sends `height`, `answer`, `state`, `ask`, `error`, `open` and `shortcut`. Each message is decoded with a Schema, and the client accepts only messages whose `source` is its own iframe's `contentWindow`.
- **Links.** A link would navigate the frame, which the app's `frame-src` refuses, leaving it blank. The bridge prevents a click on an `http(s)` link the block didn't handle itself and posts `open` with its URL. The client opens it with `app.openExternal`, only while `navigator.userActivation.isActive`, so a block can't open pages on its own; the schema accepts only `http(s)` URLs.
- **Shortcuts.** The frame keeps the keyboard, so the lesson's window never hears a key pressed while the focus is in the block. The bridge posts `shortcut` for the app's ⌘ shortcuts only (⌘B, ⌥⌘B, ⌘L, ⌘↵ and ⌘.), a task after the key, unless the block prevented its default. The client dispatches it again as a `keydown` on the iframe, which bubbles to the window listeners that own the shortcuts, only while `navigator.userActivation.isActive`. The message implies ⌘, so a block can't make the client press anything else.
- **What a block starts with.** `init` arrives only once the page has loaded, after the block's own scripts ran, so a block reading `dojo.answer` as it starts would see nothing. Main therefore also writes the block's start into the page, as a JSON `<script>` ahead of the bridge: whether it is marked `answer`, its saved answer and state, and `readOnly`. `init` then replaces `readOnly`, and the answer and state unless the block already set them as it started, and the bridge alone knows from the start whether `setAnswer` may run. The saved values come from the lesson's progress whether the block comes from the file or from a draft, since the tutor may rewrite a published lesson.
- **Loading a fixed block.** Each `custom` block in a lesson carries `version`, a hash of its HTML, and the client keys the block's frame by it, so a fix the tutor publishes loads at once, even over a block that broke.

## Client

- **Theme.** The Iris tokens are the block every view prototype shares (`docs/prototypes/ask-selection.html:29-53`). The tokens it leaves out (`--card-foreground`, `--secondary`, `--secondary-foreground`, `--accent-foreground` and `--sidebar-foreground`) come from `docs/prototypes/visual-style.html:54-128`.
- **Router.** TanStack Router with file-based routes and hash history, since the app loads from `file://`. Pages decode their params with VOs.

  ```
  /                                   launcher
  /dojos/$dojoId/                     Overview
  /dojos/$dojoId/mission              Mission
  /dojos/$dojoId/resources            Resources
  /dojos/$dojoId/records              Learning records
  /dojos/$dojoId/references/$slug     reader
  /dojos/$dojoId/lessons/$number      lesson: live, draft or finished
  ```

  Settings is a panel over any route, so it is not a route. It is a selective context, `application/contexts/settings/settings-panel.context.ts`, whose value is a state in `domain/states/`.
- **Subscriptions.** A new role, `application/subscriptions/<agg>/use-<name>.subscription.ts`.
  - `use-dojo-events.subscription.ts` mounts in the Dojo's layout route and subscribes before its queries fetch.
  - It decodes each event with its DTO and applies it to the TanStack Query cache with `setQueryData`, or invalidates the key for files that change rarely.
  - It drops events whose `seq` the snapshot already holds, and batches draft deltas per animation frame.
  - Components read ordinary queries and never see an event.
  - The IPC adapter hands events over as plain callbacks, with no `Stream`, to keep Effect out of the bundle as the handbook asks.
- **Markdown.** `react-markdown` with `remark-gfm`, `remark-math` and `rehype-katex`. A code component sends ` ```mermaid ` to Mermaid and everything else to Shiki. Mermaid and Shiki's languages load lazily. The server sends `prose` blocks as Markdown source.
- **Composer.** Tiptap 3 with a minimal schema: document, paragraph, text, history, and an inline atom node `passage` rendered by a React node view. A message in the domain is `ReadonlyArray<TextSegment | PassageSegment>`, so the editor can be swapped without touching anything else.
- **`freeform` code editor.** Our own: a transparent `textarea` over a `<pre>` highlighted by the same Shiki highlighter and Catppuccin themes as `code` blocks, with <kbd>Tab</kbd> intercepted to indent. `recall` and `write` are a plain input and a plain `textarea`.
- **Saving answers.** Typing in a `freeform` and setting UI state are debounced in the client before the mutation runs.

## Electron security

- `contextIsolation: true`, `sandbox: true` and `nodeIntegration: false` on the window.
- A strict CSP for the app, in a `<meta http-equiv="Content-Security-Policy">` tag in `apps/client/index.html`: `script-src 'self'`, with no remote origins. Electron cannot send a header for a page loaded from `file://`, so the tag is the only way to apply one there.
- Navigation is blocked and `window.open` is denied. External links open in the system browser with `shell.openExternal`.
- The preload exposes only `invoke` and `subscribe`, and only on the app's own channels.

## Testing

The handbook's rules apply, with these additions:

- **IPC routes.** Each routes file has one test, which registers its channels on an in-memory `IpcRegistry` and invokes the happy path.
- **The Claude adapter:**
  - `ProviderRepository`'s conformance suite always runs against the fake.
  - It runs against the Claude adapter only when `DOJO_LIVE_TESTS=1` is set, on the cheapest model, before upgrading the SDK.
  - The adapter's own test feeds its mapping with SDK messages recorded from real sessions (JSONL fixtures), covering normalization, the partial `Write` and the hooks.
- **Smoke tests.** Three to five, with Playwright's `_electron.launch`, on the app built with `DOJO_FAKE_PROVIDER=1` and a temporary `userData`. They cover creating a Dojo, the draft building up, answering, finishing and feedback, and a `custom` block loading. They run on demand and before pushing, not in every `npm test`.

## Tooling

| Tool | Version on 2026-12-19 | Role |
|---|---|---|
| npm | workspaces | package manager |
| Electron | 45 | runtime |
| electron-vite | 6 (Vite 6–8) | build and dev |
| Vite | 8 | bundler, through electron-vite |
| TypeScript | 7.1 | typecheck, with `@effect/tsgo` diagnostics |
| Effect | 4.2, pinned to the minor | backend; `Schema` and the API layer in the client |
| oxlint | 1.98 | lint, including the handbook's import boundaries through `no-restricted-imports` per folder |
| oxfmt | 0.83, pinned exactly while it is 0.x | format |
| Vitest, `@effect/vitest` | 5, 4 | tests |
| happy-dom, Testing Library | 21, 16 | page tests |
| Playwright | latest | smoke tests only |
| electron-builder | 26 | the local `.app` |

Libraries outside the handbook's stack, added with the learner:

- `@anthropic-ai/claude-agent-sdk`
- `@anthropic-ai/sdk`, only to check an API key with `models.list()`, which is free and answers 401 to a bad key
- `@modelcontextprotocol/sdk`
- remark (`remark-parse`, `remark-frontmatter`, `remark-gfm`, `remark-math`), `rehype-katex` and `react-markdown`
- `yaml`
- Shiki
- KaTeX
- Mermaid
- Tiptap 3
- shadcn/ui on Base UI (`@base-ui/react`), chosen at `shadcn init`, so the generated primitives import Base UI instead of Radix
- Playwright

## Running

- **`npm run dev`** runs the app with its data under a separate `userData` ("Dojo Dev"), so development never touches the learner's Dojos.
- **`npm run package`** builds an unsigned `Dojo.app` with electron-builder: ad hoc signature, no notarization, no auto-update, no dmg. It goes in `/Applications`.

## Departures from the handbook

1. **Transport.** IPC instead of HTTP: routes register on an `IpcRegistry`, and client adapters are `ipc-<concept>.repository.ts`.
2. **The provider port** returns a session tied to a `Scope` instead of an entity.
3. **New role in the server:** `application/supervisors/<agg>/<name>.supervisor.ts`.
4. **New role in the client:** `application/subscriptions/<agg>/use-<name>.subscription.ts`.
5. **Domain imports.** Domain services may import pure parsing libraries.
6. **Provider conformance.** The suite runs against the real provider only on demand.
7. **Lint and format.** oxlint and oxfmt, which the handbook does not name.
8. **Electron glue.** `apps/server/src/infrastructure/electron/` holds the code that only talks to Electron and is neither a route nor an adapter: the main window, the app menu, the `IpcRegistry` and the `userData` path.
9. **Smoke tests.** Playwright files are `smoke/*.smoke.ts` at the root, outside both apps, so Vitest never picks them up.

## What the spike found

`npm run record:claude` recorded short sessions on SDK 0.3.353 (CLI 2.1.353) with `claude-haiku-5-5`, into `apps/server/src/infrastructure/repositories/provider/fixtures/`. The adapter's tests replay them.

- **`PostToolUse` output: `{ decision: "block", reason }`.** Both outputs return the issues within the same turn: in both recordings the agent wrote `notes.md` again, fixed, before the `result`. The adapter uses `decision: "block"`, the output Claude Code documents for feeding a reason back after a tool has run, rather than `hookSpecificOutput.additionalContext`. Neither output shows in the SDK's messages, whose `tool_result` still reads "File created successfully", so only the agent's next move shows the issues arrived.
- **Streamed `Write` input: a median of 11 characters per `input_json_delta`.** In `write-file`, a 4,316-character file streamed in 388 deltas of 0 to 31 characters, the first one empty. The deltas split `file_path` as well as `content`, so the incremental reader has to hold the path until it closes before it reports progress.
- **The Claude Code login with `settingSources: []`: it works.** Every recording ran full turns on the login, with `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` removed from `env`, and `system/init` reported `apiKeySource: "none"`.
  - The login brings its claude.ai connectors along as MCP tools (`mcp__claude_ai_…`), whatever `tools` and `settingSources` say. `strictMcpConfig: true` keeps them out, and so does `settings: { disableClaudeAiConnectors: true }`. The adapter passes `strictMcpConfig: true`, which still admits the servers in `mcpServers`.
  - The CLI resolves `cwd` through symlinks: a session opened in `/tmp/dojo-recording/dojo` reports `/private/tmp/dojo-recording/dojo`, and the agent writes under `/private/tmp`. The path policy resolves both sides before it compares them.
  - The login probe (plan 02) reads `initializationResult().account` from a session whose prompt never yields. Only `tokenSource: "none"` means no login, and a key in `env` wins over the login, so the key is dropped. It works from the packaged `Dojo.app` once the CLI is unpacked from the asar and passed as `pathToClaudeCodeExecutable`.
- **User messages pushed back to back: one turn each.** A live probe (Haiku, `settingSources: []`) pushed two `SDKUserMessage`s into the streaming prompt at once, and the CLI answered each in its own turn, with a `result` apiece. Sending a queue that way would end the first turn while the tutor still answers the next, so the learner would get the turn and lose Stop. The adapter sends a queue as one `SDKUserMessage` whose content holds each message as its own text block, in order.
