# Serve the connection over IPC

The renderer asks main which Claude connection is in use and gets an answer over IPC, through every layer both apps will use from now on. The preload exposes `window.dojo.invoke` and `window.dojo.subscribe` on the app's own channels only. Main registers the `connection.get` channel on the `IpcRegistry`, runs its controller through the app's runtime, and reads `<userData>/connection.json`. The client reads the answer through its `ipc-connection` adapter and the `useConnection` query. Nothing on screen changes yet.

## Acceptance criteria

Tested through the `getConnection` controller, `connection.routes.test.ts` on an in-memory `IpcRegistry`, the `ConnectionRepository` conformance suite (file-system adapter on a fresh temporary directory, and the fake), the preload's bridge factory, and the client's `ipc-connection` adapter against a stub `invoke`.

- [ ] With no connection file, nothing is in use. Example: `getConnectionController(undefined)` with an empty store gives `{ status: 200, body: { inUse: null, hasApiKey: false } }`.
- [ ] A stored connection is read back. Example: `connection.json` holding `{ "version": 1, "inUse": "claude-code", "apiKey": null }` gives `{ status: 200, body: { inUse: "claude-code", hasApiKey: false } }`.
- [ ] A file of another version is an infrastructure failure. Example: `{ "version": 2, "inUse": null, "apiKey": null }` gives `{ status: 500, body: { _tag: "InternalError" } }`.
- [ ] The route reaches the controller. Example: invoking `connection.get` with `{}` on the in-memory registry gives `{ status: 200, body: { inUse: null, hasApiKey: false } }`.
- [ ] The preload rejects channels the app doesn't declare. Example: the bridge built over a recording `ipcRenderer`, called with `invoke("nope.x", {})`, rejects, and the recorder holds no message; `invoke("connection.get", {})` sends one message on `connection.get`.
- [ ] The client adapter returns an entity, and retries only transport failures. Example: a stub `invoke` answering `{ status: 200, body: { inUse: "api-key", hasApiKey: true } }` gives a `Connection` with `inUse` `"api-key"`; a stub that never resolves fails with `InfrastructureException` after 3 attempts, which `TestClock` drives.

## Verification

- `npm test` covers every criterion
- `npm run typecheck && npm run lint` covers the boundaries the new folders must respect
- Reviewer judgement: in `npm run dev`, `await window.dojo.invoke("connection.get", {})` in the devtools console answers `{ status: 200, body: { inUse: null, hasApiKey: false } }`

## Constraints

- The transport, `connection.json` and DTO rules in the plan's Constraints.
- `IpcRegistry` has two adapters: `electron-ipc-registry.ts` wraps `ipcMain.handle`, and `in-memory-ipc-registry.ts` keeps handlers in a map for route tests.
- Main builds one `ManagedRuntime` from `infrastructure/app.layer.ts`, registers every routes file on the Electron registry before the window loads, and disposes the runtime on `will-quit`.
- `packages/api-schema` declares the channel and topic names as schemas (`Schema.Literals`) that the preload and the routes both import.
- The client's port, entity and adapter follow `.claude/skills/ts-handbook/references/frontend.md`, with `invoke` in place of `fetch`.
- `window.dojo`'s type is declared once, in `apps/client/src/infrastructure/dojo-bridge.d.ts`, from the same schemas.

## Interfaces

- Produces `IpcRegistry` with `register(channel: Channel, handler: (body: unknown) => Promise<{ status: number; body: unknown }>): void`, in `apps/server/src/infrastructure/electron/ipc-registry.ts`, for every later routes file.
- Produces `ClientEventRepository` with `publish(topic: Topic, event: unknown): Effect<void, InfrastructureException>`, in `apps/server/src/domain/repositories/client-event.repository.ts`, with `electron-client-event.repository.ts` and `in-memory-client-event.repository.ts`, for `task-2`.
- Produces the client port `ServerEventRepository` with `subscribe(topic: Topic, onEvent: (event: unknown) => void): () => void`, and its `ipc-server-event.repository.ts` adapter and fake, for `task-2`.
- Produces `ConnectionRepository` with `get: Effect<Connection, InfrastructureException>` and `save(connection: Connection): Effect<void, InfrastructureException>`, for `task-3` and `task-4`. The file-system adapter's `layer({ path, encrypt, decrypt })` takes the encryption functions, so tests pass reversible ones and main passes `safeStorage`'s async calls.
- Produces the server entity `Connection` (`inUse: Option<ConnectionMethod>`, `apiKey: Option<Redacted<ApiKey>>`) and the VOs `ConnectionMethod` and `ApiKey`, for `task-3` and `task-4`.
- Produces the response DTO `Api.ConnectionDto` (`{ inUse, hasApiKey }`), the error DTOs `Api.InvalidRequestErrorDto` and `Api.InternalErrorDto`, and the client query `useConnection()`, for `task-2`.

## Reading context

- `docs/DESIGN.md:20-43` shows the transport and why IPC.
- `docs/DESIGN.md:47-65` shows the `Connection` aggregate and the file-system adapter rules.
- `.claude/skills/ts-handbook/references/backend.md` shows ports, adapters, controllers, routes and composition.
- `.claude/skills/ts-handbook/references/frontend.md` § HTTP adapter and § Runtime show the client adapter and runtime, which `ipc-` replaces `fetch` in.
- `.claude/skills/ts-handbook/references/dtos.md` shows the DTO rules.
- `.claude/skills/ts-handbook/references/testing.md` shows the conformance suite and the route test.

## Files affected

- `apps/server/src/preload.ts`, `apps/server/src/preload.test.ts`
- `apps/server/src/main.ts`
- `apps/server/src/infrastructure/electron/ipc-registry.ts`, `apps/server/src/infrastructure/electron/electron-ipc-registry.ts`, `apps/server/src/infrastructure/electron/in-memory-ipc-registry.ts`
- `apps/server/src/domain/entities/connection.entity.ts`
- `apps/server/src/domain/value-objects/connection-method.vo.ts`, `apps/server/src/domain/value-objects/api-key.vo.ts`, and their tests
- `apps/server/src/domain/repositories/connection.repository.ts`, `apps/server/src/domain/repositories/client-event.repository.ts`
- `apps/server/src/domain/exceptions/infrastructure.exception.ts`
- `apps/server/src/application/use-cases/connection/get-connection.use-case.ts`
- `apps/server/src/infrastructure/controllers/connection/get-connection.controller.ts`, `apps/server/src/infrastructure/controllers/connection/get-connection.controller.test.ts`
- `apps/server/src/infrastructure/routes/connection.routes.ts`, `apps/server/src/infrastructure/routes/connection.routes.test.ts`
- `apps/server/src/infrastructure/repositories/connection/fs-connection.repository.ts`, `in-memory-connection.repository.ts`, `connection.repository.conformance.ts`, and their tests
- `apps/server/src/infrastructure/repositories/client-event/electron-client-event.repository.ts`, `in-memory-client-event.repository.ts`
- `apps/server/src/infrastructure/app.layer.ts`
- `packages/api-schema/src/dtos/shared/channel.dto.ts`, `topic.dto.ts`, `invalid-request-error.dto.ts`, `internal-error.dto.ts`
- `packages/api-schema/src/dtos/connection/connection.dto.ts`
- `packages/api-schema/src/index.ts`
- `apps/client/src/infrastructure/dojo-bridge.d.ts`
- `apps/client/src/domain/entities/connection.entity.ts`, `apps/client/src/domain/repositories/connection.repository.ts`, `apps/client/src/domain/repositories/server-event.repository.ts`, `apps/client/src/domain/exceptions/infrastructure.exception.ts`
- `apps/client/src/infrastructure/repositories/connection/ipc-connection.repository.ts`, `in-memory-connection.repository.ts`, `connection.repository.conformance.ts`, and their tests
- `apps/client/src/infrastructure/repositories/server-event/ipc-server-event.repository.ts`, `in-memory-server-event.repository.ts`
- `apps/client/src/infrastructure/app.layer.ts`
- `apps/client/src/application/contexts/app/runtime.context.ts`
- `apps/client/src/application/queries/connection/use-connection.query.ts`
- `apps/client/src/tanstack-query.d.ts`
- `apps/client/src/routes/__root.tsx`

## Blocked by

none
