# Agree the lesson through `propose_lesson`

When the tutor proposes the session's lesson, it calls `propose_lesson({ title, objective, duration, warmup })` on the app's local MCP server. The app checks the fields, keeps the proposal in `dojo.json`, and shows it as the lesson "Being agreed":
- the Overview's lesson tile reads "Lesson 1, proposed" and "Waiting for your OK";
- the sidebar's lesson list shows it with a turn marker;
- its page shows the title, objective, duration and what the warm-up covers.

Calling again replaces the proposal. Each session reaches the server with its own token, which only reaches its own Dojo.

## Acceptance criteria

Tested through `mcp.routes.ts` with a real MCP client from `@modelcontextprotocol/sdk` over HTTP against the server on a random port, the `proposeLesson` controller with fakes, the supervisor's `SessionSpec`, and page tests of `/dojos/$dojoId/` and `/dojos/$dojoId/lessons/$number`.

- [ ] The tool lists its schema. Example: `tools/list` with Dojo A's token gives `propose_lesson`, whose `inputSchema` requires `title`, `objective` and `duration`, with `duration` an integer and `warmup` an optional string.
- [ ] Unknown tokens are refused. Example: a request with no `Authorization` header, or with `Bearer nope`, gets HTTP 401.
- [ ] A proposal is stored and shown. Example: `tools/call propose_lesson { title: "Ownership", objective: "Predict moves", duration: 15 }` with Dojo A's token, in a Dojo with no lessons:
  - answers `{ content: [{ type: "text", text: "Proposal saved. Agree it with the learner in the chat, then write the lesson and call publish_lesson." }] }`;
  - leaves A's `dojo.json` with `proposal: { number: 1, title: "Ownership", objective: "Predict moves", duration: 15, warmup: null }`;
  - makes the client-event store gain `LessonProposed`.
- [ ] Each token reaches only its Dojo. Example: the same call with Dojo B's token changes only B's `dojo.json`.
- [ ] Bad input answers an error the agent can act on. Example:
  - `{ title: "", objective: "x", duration: 15 }` answers `isError: true` with text naming `title`;
  - in a Dojo with lesson 1 published, a call without `warmup` answers `isError: true` with "warmup is required: say in a sentence what the warm-up covers.", and the proposal is unchanged.
- [ ] Calling again replaces the proposal. Example: a second call with `title: "Borrowing"` leaves `proposal.title` `"Borrowing"`.
- [ ] Sessions get the server and the tool. Example: a session opened by the supervisor has `spec.mcp` `{ url: "http://127.0.0.1:<port>/mcp", token }`, and the Claude adapter passes `mcpServers.dojo` with `Authorization: "Bearer <token>"` and `allowedTools` containing `mcp__dojo__propose_lesson`.
- [ ] The page shows "Being agreed". Example: with the proposal above:
  - the Overview's lesson tile shows "Lesson 1, proposed", "Ownership" and "Waiting for your OK";
  - the sidebar's lessons list shows "Being agreed" with a turn dot;
  - `/dojos/$dojoId/lessons/1` shows the heading "Being agreed", the title, objective and "15 min", and "Your tutor proposes it from your learning records. Agree or change it in the chat.".

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev` with a real connection, after the mission and resources, the tutor calls `propose_lesson` and the Overview's tile fills in

## Constraints

- The plan's Constraints on the MCP server, the tool schemas, the session options and `dojo.json`.
- The token is 32 random bytes, hex-encoded, generated when a session opens and forgotten when its scope closes.
- The MCP server starts once with the runtime, as a scoped resource, and closes with it.
- The proposal's `number` is one more than the highest lesson number on disk.
- Strings, from `docs/prototypes/lesson-cycle.html` and `docs/prototypes/create-dojo.html`: "Being agreed", "Lesson 1, proposed", "Waiting for your OK", "Your tutor proposes it from your learning records. Agree or change it in the chat.". Before any proposal, the lesson page's blocks area shows a skeleton with "Written once you agree."

## Interfaces

- Consumes `SessionSpec`, the Claude adapter and the supervisor, from plans 03 and 04.
- Consumes `Overview` and `DojoSidebar`, from plan 05.
- Produces `McpToolRegistry` with `register(tool: { name; description; input: Schema; handler: (input, dojoId) => Effect<{ text: string; isError: boolean }> })`, for `task-3` and plan 07's `give_feedback`.
- Produces `SessionSpec.mcp: { url: string; token: string }`.
- Produces `Api.ProposeLessonRequestDto` and `Api.LessonProposedDto`, and the client's `useLessons(dojoId)` on the key `["lessons", dojoId]`, listing proposals and lessons, for `task-3`.
- Produces the route `apps/client/src/routes/dojos.$dojoId.lessons.$number.tsx`, for `task-3` and `task-4`.

## Reading context

- `docs/DESIGN.md:160-171` shows the MCP server.
- `docs/SPEC.md:68-70` shows `propose_lesson`.
- `docs/prototypes/lesson-cycle.html:290-300` and `docs/prototypes/lesson-cycle.html:400-410` show "Being agreed" in the sidebar and on the page.
- `docs/prototypes/create-dojo.html:340-350` shows the Overview's proposal tile.

## Files affected

- `apps/server/src/infrastructure/routes/mcp.routes.ts`, `mcp.routes.test.ts`
- `apps/server/src/application/use-cases/lesson/propose-lesson.use-case.ts`
- `apps/server/src/application/exceptions/lesson/warmup-required.exception.ts`
- `apps/server/src/infrastructure/controllers/lesson/propose-lesson.controller.ts`, `propose-lesson.controller.test.ts`
- `apps/server/src/domain/entities/dojo.entity.ts`, `apps/server/src/domain/entities/lesson-proposal.entity.ts`
- `apps/server/src/infrastructure/repositories/dojo/fs-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/infrastructure/app.layer.ts`, `apps/server/src/main.ts`
- `packages/api-schema/src/dtos/lesson/propose-lesson-request.dto.ts`, `lesson-proposed.dto.ts`, `lesson-summary.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/lesson-summary.entity.ts`, `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`, `lesson.repository.conformance.ts`
- `apps/client/src/application/queries/lesson/use-lessons.query.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/dojo/Overview.tsx`, `DojoSidebar.tsx`, `apps/client/src/ui/components/lesson/BeingAgreed.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.tsx`, `dojos.$dojoId.lessons.$number.test.tsx`, `dojos.$dojoId.index.test.tsx`
- `package.json`, `package-lock.json`

## Blocked by

task-1
