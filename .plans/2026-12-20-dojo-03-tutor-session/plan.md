# Plan for the tutor session

## Scope

The learner types a topic in the launcher and presses ↵. Dojo creates the Dojo's folder, opens a Claude session in it with the `teach` system prompt and the kickoff message, and moves to the Dojo, where the mission interview fills the centre column. The tutor's reply streams in as it is written, the learner answers from a Tiptap composer, and the turn shows as "Your turn" or "Tutor is working". The tutor's tool use shows as quiet lines in plain words ("Searched the web for …", "Resources saved"). Every event is kept in the Dojo's own transcript, so the conversation survives a restart. Underneath, this plan builds the provider port's session (`open`) with its Claude adapter, fake and conformance suite, the sandbox hook that keeps the agent inside its Dojo folder, and the session supervisor. It starts with a spike that records real SDK sessions as fixtures and answers DESIGN's open questions.

This is the third of eleven stacked plans. Its branch starts from plan 02's (`connect-claude`).

## Out of scope

- The queue, Stop, failures, Reconnect, model and effort, quitting and resuming: plan 04 (`session-control`).
- Moving the interview to the chat column when the mission is saved, the Overview and the Dojo views: plan 05 (`dojo-views`).
- The MCP server and the app tools: plan 06 (`lessons`).
- The Dojo switcher's menu, the badge and archiving: plan 09 (`dojo-switcher`). This plan shows only the open Dojo's switcher card.
- Passages in the composer: plan 10 (`ask-selection`).

## Constraints

- Channels: `dojo.create`, `dojo.list`, `session.send`, `session.getTranscript`. Topic: `dojo`.
- Every event on the `dojo` topic carries `dojoId` and `seq`. `seq` is per Dojo, starts at 1, increases by one per event, and survives restarts because the transcript stores it. Every snapshot a query reads carries the `seq` it reflects.
- Storage, as `docs/SPEC.md:28-46` sets it:
  - Each Dojo is `<userData>/dojos/<id>/`, with `id` from `crypto.randomUUID()`.
  - `.dojo/dojo.json` is `{ "version": 1, "topic": string, "liveSession": { "id": string, "nativeId": string | null } | null, "proposal": null, "model": null, "effort": null, "archived": false }`. Later plans fill the null fields. Decoding fails on any other `version`.
  - Each session's transcript is `.dojo/sessions/<sessionId>.jsonl`, append-only. Each line is `{ "seq": number, "at": ISO string, "event": TranscriptEvent }`.
- The Claude session's `query()` options:
  - `cwd`: the Dojo folder
  - `settingSources: []`
  - `tools: ["Read", "Write", "Edit", "Glob", "Grep", "WebSearch", "WebFetch"]`, with no `Bash`
  - `permissionMode: "bypassPermissions"` and `allowDangerouslySkipPermissions: true`
  - `includePartialMessages: true`
  - `env`: built from `process.env`; with the API key it sets `ANTHROPIC_API_KEY`, and with the Claude Code login it removes `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN`
  - `systemPrompt`: the `teach` prompt as a plain string
  - `hooks.PreToolUse`: the path policy
  - `pathToClaudeCodeExecutable`: from `resolveClaudeExecutable`, when packaged
- The path policy (`path-policy.service.ts`): `Read`, `Glob` and `Grep` are allowed only inside the Dojo folder; `Write` and `Edit` only inside it and outside `.dojo/`; paths are read as the CLI reads them (trimmed, with a leading `~` expanded) and resolved before deciding, so `~`, `..` and symlinks can't escape. A deny returns `{ hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason } }`.
- The `teach` system prompt is adapted from `https://github.com/mattpocock/skills/blob/main/skills/productivity/teach/SKILL.md` as `docs/SPEC.md:53` says: it drops `assets/` and HTML lessons, and keeps the mission, resources, learning records, references and `NOTES.md`. It lives in `apps/server/src/application/supervisors/session/teach.prompt.md`, imported as a raw string, and credits its source in a first-line comment.
- The kickoff for a Dojo's first session is exactly:

  ```
  Today is <YYYY-MM-DD>. This is the learner's first session, so there are no earlier lessons.
  The learner wants to learn: <topic>
  ```

  The date comes from Effect's `Clock`, in the Mac's local time zone.
- The session supervisor is `apps/server/src/application/supervisors/session/session.supervisor.ts`, as `docs/DESIGN.md:88-111` sets it. Use cases call it, and it never calls a use case.
- Tool activity is described in plain words, never with file names (`docs/SPEC.md:270`).
- Live tests (`DOJO_LIVE_TESTS=1`) run on `claude-haiku-5-5`.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Record Claude sessions as fixtures](task-1.md) | — | S | high risk: the spike settles the SDK's behaviour before code depends on it |
| 2 | [Stream a Claude session through the provider port](task-2.md) | 1 | M | prefactor: the session every later task drives |
| 3 | [Create a Dojo from the launcher](task-3.md) | 2 | M | first end-to-end flow |
| 4 | [Stream the tutor's replies into the chat](task-4.md) | 3 | M | the conversation itself |
| 5 | [Show tool activity as quiet lines](task-5.md) | 4 | S | rides on the event stream task 4 builds |
