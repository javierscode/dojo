# Show tool activity as quiet lines

While the tutor works, each tool it uses shows in the conversation as a quiet line in plain words, never a file name: "Searched the web for beginner sourdough guides", "Reading x.com", "Reading your mission", "Resources saved". A running tool's line has a spinner, and a finished one stays as a static line. Activity on `NOTES.md` shows nothing, since the learner never sees that file. The lines are kept in the transcript, so they read back after a restart.

## Acceptance criteria

Tested through `tool-activity-label.service.test.ts`, the `getTranscript` controller with the provider fake, and page tests of `/dojos/$dojoId/` with scripted server events.

- [ ] Each tool and path gets its plain-words label. Example, with root `/d`:
  - `label({ root: "/d", tool: "WebSearch", input: { query: "tartine" }, status: "running" })` gives `"Searched the web for tartine"`.
  - `WebFetch` of `https://x.com/a` gives `"Reading x.com"`.
  - `Read` of `/d/MISSION.md` gives `"Reading your mission"`.
  - `Read` of `/d/lessons/0003-ownership.md` gives `"Reading lesson 3"`.
  - `Write` of `/d/RESOURCES.md` gives `"Saving your resources"` while running and `"Resources saved"` when done.
  - `Glob` with no path gives `"Looking through your Dojo"`.
  - `Read` of `/d/NOTES.md` gives `None`.
- [ ] Activity is kept in the transcript. Example: the fake scripting `[ToolActivity({ toolUseId: "t1", tool: "WebSearch", input: { query: "tartine" }, status: "running" }), ToolActivity({ toolUseId: "t1", …, status: "done" }), TurnEnded("completed")]` makes `getTranscript` give one `{ kind: "activity", id: "t1", label: "Searched the web for tartine", status: "done" }` item.
- [ ] A running line spins, and a done one is static. Example: a pushed activity event with `status: "running"` shows "Searched the web for tartine" with a `progressbar`. When the event for the same `id` with `status: "done"` arrives, the line stays and the progress bar goes.
- [ ] Hidden activity leaves no line. Example: a `Write` of `/d/NOTES.md` adds no item to the transcript and no line to the page.

## Verification

- `npm test` covers every criterion

## Constraints

- Labels never contain a file name or a path (`docs/SPEC.md:270`).
- The full label table, by tool and target:

  | Target | `Read`, `Glob`, `Grep` | `Write` or `Edit` while running | `Write` or `Edit` when done |
  |---|---|---|---|
  | `MISSION.md` | "Reading your mission" | "Saving your mission" | "Mission saved" |
  | `RESOURCES.md` | "Reading your resources" | "Saving your resources" | "Resources saved" |
  | `learning-records/` | "Reading your learning records" | "Writing a learning record" | "Learning record saved" |
  | `reference/` | "Reading your references" | "Writing a reference" | "Reference saved" |
  | `lessons/NNNN-*` | "Reading lesson N" | "Writing lesson N" | "Lesson N written" |
  | `.dojo/` | "Reading your progress" | none, since the hook denies it | none |
  | `NOTES.md` | none | none | none |
  | anything else in the Dojo | "Looking through your Dojo" | "Saving a file" | "File saved" |

  - `WebSearch` gives "Searched the web for <query>".
  - `WebFetch` gives "Reading <host>".
  - A failed tool keeps its running label and shows it muted.
- `tool-activity-label.service.ts` is a pure domain service over the tool name, its input and the Dojo root.
- The supervisor labels each `ToolActivity` event before appending it as `TranscriptEvent.ToolActivity { id, label, status }`, so the client never sees a path.

## Interfaces

- Consumes `ProviderEvent.ToolActivity { toolUseId, tool, input, status }`, from `task-2`.
- Consumes the supervisor's event loop, `TranscriptRepository` and `ChatThread`, from `task-4`.
- Produces `label(input: { root: string; tool: string; input: unknown; status: "running" | "done" | "failed" }): Option<string>` in `apps/server/src/domain/services/tool-activity-label.service.ts`, for plan 05, whose "Mission saved" comes from this label.
- Produces the activity line component `ActivityLine` in `apps/client/src/ui/components/chat/ActivityLine.tsx`.

## Reading context

- `docs/prototypes/create-dojo.html:270-280` shows the activity lines and their spinner.
- `docs/SPEC.md:270` shows the plain-words rule.

## Files affected

- `apps/server/src/domain/services/tool-activity-label.service.ts`, `tool-activity-label.service.test.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/infrastructure/controllers/session/get-transcript.controller.test.ts`
- `packages/api-schema/src/dtos/session/tool-activity-changed.dto.ts`, `transcript.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/transcript.entity.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/chat/ActivityLine.tsx`, `ChatThread.tsx`
- `apps/client/src/routes/dojos.$dojoId.index.test.tsx`

## Blocked by

task-4
