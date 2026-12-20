# Plan for lessons

## Scope

The tutor proposes each lesson through the app tool `propose_lesson`. The proposal shows as the lesson "Being agreed", in the Overview's lesson tile, the lesson list and the lesson's page. Once the learner agrees in the chat, the tutor writes the lesson file, and the page builds up live from the `Write` call as the SDK streams it: each block appears once its fence closes, read-only, with "Your tutor is writing" at the end. The tutor then calls `publish_lesson`. The app checks the file against every rule in the spec and returns each issue with its line, so the tutor fixes the file and calls again. When it passes, the lesson is published and rendered:
- `prose` as Markdown, with GFM, KaTeX and Mermaid;
- `code` highlighted by Shiki;
- `quiz`, `freeform` and `custom` as their numbered panels, still read-only.

The Dojo's phase moves from `planning` to `studying`. Underneath, this plan builds the lesson parser, the local MCP server the tools run on, and the two lesson aggregates.

This is the sixth of eleven stacked plans. Its branch starts from plan 05's (`dojo-views`).

## Out of scope

- Answering quizzes and freeform blocks, finishing, feedback and the next lesson: plan 07 (`lesson-cycle`).
- `give_feedback`: plan 07's `task-4`.
- `custom` blocks' content: plan 11 (`custom-blocks`). This plan shows their head ("Interactive" or "Interactive figure") over an empty body.
- Past lessons and their conversations: plan 08.

## Constraints

- The MCP server is `docs/DESIGN.md:160-171`'s:
  - `infrastructure/routes/mcp.routes.ts` is the only file that imports `@modelcontextprotocol/sdk` and `node:http`.
  - It runs the SDK's low-level `Server` with `StreamableHTTPServerTransport` on a `node:http` server bound to `127.0.0.1`, on a random port, at the path `/mcp`.
  - Each session gets its own bearer token, which maps to its Dojo, and every request without a known token gets 401.
- Tool input schemas come from their request DTOs through `Schema.toJsonSchemaDocument`. `tools/call` decodes with the DTO and runs the controller and use case.
  - A failure answers `isError: true`, with text the agent can act on.
  - Validation issues are listed one per line as `line <n>: <message>`.
- The session's options gain `mcpServers: { dojo: { type: "http", url: "http://127.0.0.1:<port>/mcp", headers: { Authorization: "Bearer <token>" } } }`, and `allowedTools` lists `mcp__dojo__propose_lesson` and `mcp__dojo__publish_lesson`.
- The lesson file format and every validation rule are `docs/SPEC.md:105-167`'s. Quiz options count as clearly different lengths, which is a warning and not blocking, when the longest is more than twice the shortest and at least 20 characters longer.
- A lesson's number is its file name's `NNNN`. Its progress file is `.dojo/lessons/NNNN-<slug>.json`:

  ```
  {
    "version": 1, "sessionId": string, "published": true, "finished": false,
    "answers": {}, "uiState": {}, "quizHistory": {}, "feedback": null
  }
  ```

  Plan 07 fills `answers`, `quizHistory` and `feedback`, and plan 11 fills `uiState`.
- `dojo.json`'s `proposal` becomes `{ "number": number, "title": string, "objective": string, "duration": number, "warmup": string | null } | null`. Its `version` stays 1, since plan 03 wrote `proposal: null`.
- New channels: `lesson.get`, `lesson.list`.
- New events on the `dojo` topic: `LessonProposed`, `LessonPublished`, `DraftUpdated`, `DraftDropped`.
- The phase is derived by `phase.service.ts` from the Dojo and its lessons' progress, as `docs/SPEC.md:86-103` sets it, and never stored. `Api.DojoDto.phase` comes from it.
- Shiki runs with its JavaScript regex engine (`createJavaScriptRegexEngine`), so the app's CSP needs no `wasm-unsafe-eval`. Themes are `catppuccin-latte` and `catppuccin-mocha`, and languages load lazily. Mermaid loads lazily too.
- The lesson DTO leaves out each quiz option's `correct` and every explanation (`docs/DESIGN.md:86`).

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Parse lesson files](task-1.md) | — | M | prefactor: publishing and the draft both parse |
| 2 | [Agree the lesson through `propose_lesson`](task-2.md) | 1 | M | high risk: the MCP server the agent calls |
| 3 | [Publish a lesson and render it](task-3.md) | 2 | M | |
| 4 | [Build the draft live](task-4.md) | 3 | M | renders blocks with task 3's components |
