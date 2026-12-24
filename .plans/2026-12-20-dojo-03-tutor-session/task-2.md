# Stream a Claude session through the provider port

The provider port opens a session that streams normalized events, tied to a `Scope`. The Claude adapter runs `query()` in streaming-input mode inside the Dojo's folder, feeds each `send` into the prompt queue, and maps the SDK's messages to `SessionStarted`, `TextDelta`, `ToolActivity` and `TurnEnded`. Its `PreToolUse` hook keeps the agent inside the folder. Closing the scope stops the CLI, however the caller exits. The fake plays a scripted session, so every later use case runs without Claude.

## Acceptance criteria

Tested through the `ProviderRepository` conformance suite (always against the fake, and against the Claude adapter with `DOJO_LIVE_TESTS=1`), the Claude adapter's own test fed with task 1's fixtures through an injected `query`, and `path-policy.service.test.ts`.

- [ ] A plain reply maps to the normalized events. Example: `text-reply.jsonl` gives exactly `[SessionStarted({ nativeId: "session-0" }), TextDelta(…)…, TurnEnded({ reason: "completed" })]`, and the joined `TextDelta` texts equal the fixture's final assistant text.
- [ ] Tool use maps to activity with its input. Example: `write-file.jsonl` gives a `ToolActivity({ toolUseId, tool: "Write", input: { file_path, content }, status: "running" })` followed by the same `toolUseId` with `status: "done"`.
- [ ] The path policy keeps tools inside the Dojo. Example, with root `/d`:
  - `decide({ root: "/d", tool: "Read", path: "/d/../other/MISSION.md" })` gives `deny`;
  - `{ tool: "Write", path: "/d/.dojo/dojo.json" }` gives `deny`;
  - `{ tool: "Write", path: "/d/lessons/0001-x.md" }` gives `allow`;
  - `{ tool: "Glob", path: undefined }` gives `allow`.
- [ ] The hook answers a deny in the SDK's shape. Example: the adapter's `PreToolUse` callback, for `Read` of `/etc/hosts` with `cwd` `/d`, returns `{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: "Dojo's tutor can only read inside its Dojo." } }`.
- [ ] `send` feeds the streaming prompt. Example: after `session.send({ text: "hi" })`, the injected `query`'s prompt iterable yields `{ type: "user", message: { role: "user", content: "hi" }, parent_tool_use_id: null }`.
- [ ] Closing the scope closes the CLI exactly once. Example: `Effect.scoped(provider.open(spec))` that ends normally, and one interrupted mid-stream, each leave the injected query with `close()` called once.
- [ ] The options isolate the session. Example: `open` with the API key credentials and `cwd` `/d` passes:
  - `cwd: "/d"` and `settingSources: []`;
  - the tool list from the plan's Constraints;
  - `permissionMode: "bypassPermissions"` and `allowDangerouslySkipPermissions: true`;
  - `includePartialMessages: true`;
  - an `env` whose `ANTHROPIC_API_KEY` is the key.

  With the Claude Code credentials, the `env` has neither `ANTHROPIC_API_KEY` nor `ANTHROPIC_AUTH_TOKEN`.
- [ ] The fake plays its script and records what it received. Example: a fake seeded with `[SessionStarted("n1"), TextDelta("pong"), TurnEnded("completed")]` emits those three events, and after `send({ text: "ping" })` its store holds `{ spec, received: [{ text: "ping" }], closed: false }`. After the scope closes, `closed` is `true`.
- [ ] Live: a real session answers. Example: with `DOJO_LIVE_TESTS=1`, the conformance suite against the Claude adapter on `claude-haiku-5-5` sends "Reply with the single word: pong", and the events end with `TurnEnded({ reason: "completed" })` after text containing "pong".

## Verification

- `npm test` covers every criterion but the live one
- `DOJO_LIVE_TESTS=1 npm test -- provider` covers the live criterion

## Constraints

- The provider port's shape is `docs/DESIGN.md:113-131`. This task adds `open` and the `ProviderSession`'s `nativeId`, `events` and `send`. Plan 04 adds `interrupt`, `setModel` and `setEffort`.
- `SessionSpec` carries `cwd`, `credentials`, `systemPrompt`, `model: Option<ModelId>`, `effort: Option<Effort>` and `resume: Option<SessionNativeId>`. Plan 04 fills `model`, `effort` and `resume`, and plan 06 adds the MCP URL and token.
- `ProviderEvent` in this task: `SessionStarted { nativeId }`, `TextDelta { text }`, `ToolActivity { toolUseId, tool, input, status: "running" | "done" | "failed" }`, `TurnEnded { reason: "completed" | "interrupted" | "failed" }`. Plan 04 adds the failure kinds, and plan 06 adds `FileWriteProgress` and `FileWritten`.
- Every option in the plan's Constraints. The adapter takes `query` as a constructor argument: `layer` passes the SDK's, and tests pass one that replays a fixture.
- `path-policy.service.ts` is a pure domain service. It resolves paths with `node:path` and takes the resolved real path as input, so it does no I/O itself. The adapter resolves symlinks before calling it.
- No mocks: the replaying `query` is a small hand-written function in the test file.

## Interfaces

- Consumes the fixtures from `task-1`.
- Consumes `ProviderRepository`, `claude-provider.repository.ts`, `in-memory-provider.repository.ts`, `provider.repository.conformance.ts`, `Credentials` and `resolveClaudeExecutable()` from plan 02.
- Produces `ProviderRepository.open(spec: SessionSpec): Effect<ProviderSession, InfrastructureException, Scope>`, with `ProviderSession = { nativeId: Effect<SessionNativeId>; events: Stream<ProviderEvent, InfrastructureException>; send(message: TutorMessage): Effect<void, InfrastructureException> }` and `TutorMessage = { text: string }`, for `task-3` and `task-4`.
- Produces the fake's store `InMemoryProviderStore`, with one entry per opened session (`{ spec, received, closed }`), and its seeding API `script(events: ReadonlyArray<ProviderEvent>)`, which queues the events for the next session to open, for `task-3`, `task-4` and every later plan.
- Produces `decide(input: { root: string; tool: string; path: string | undefined }): "allow" | "deny"` in `apps/server/src/domain/services/path-policy.service.ts`.

## Reading context

- `docs/DESIGN.md:113-158` shows the provider port, `SessionSpec`, `ProviderEvent`, the Claude adapter and the fake.
- `docs/SPEC.md:54-59` shows the isolation and tool rules.
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts` (from plan 02) shows how the adapter already builds its probe's `env`, and where the docstring records the terms note.
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` declares `Options`, `SDKUserMessage`, `HookCallbackMatcher` and `PreToolUseHookInput`.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/domain/value-objects/session-native-id.vo.ts`, `model-id.vo.ts`, `effort.vo.ts`, and their tests
- `apps/server/src/domain/services/path-policy.service.ts`, `path-policy.service.test.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`
- `apps/server/src/infrastructure/repositories/provider/in-memory-provider.repository.ts`, `in-memory-provider.repository.test.ts`
- `apps/server/src/infrastructure/repositories/provider/provider.repository.conformance.ts`

## Blocked by

task-1
