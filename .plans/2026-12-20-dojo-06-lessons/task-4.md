# Build the draft live

Once the learner agrees, the tutor writes the lesson file, and the lesson's page turns into the draft as the SDK streams the `Write` call. It shows the real title, then each block as soon as its fence closes, read-only, with "Your tutor is writing. You can answer once it is published." at the end, and a spinner on the lesson in the sidebar. Nothing can be answered until the lesson is published. Stopping the tutor mid-write drops the draft, since the file was never written, and the page goes back to "Being agreed".

## Acceptance criteria

Tested through `extractContent` (fed with plan 03's `write-file.jsonl`), the Claude adapter's mapping test, the supervisor with fakes, page tests of `/dojos/$dojoId/lessons/$number`, and a smoke test with `DOJO_FAKE_PROVIDER=1`.

- [ ] The incremental reader extracts the content so far. Example:
  - `extractContent('{"file_path":"/d/lessons/0001-a.md","content":"# Hi\\nLine')` gives `Some("# Hi\nLine")`;
  - a cut inside `\\u00e` gives the text up to the escape;
  - `'{"file_path":"/d/x.md"'` gives `None`.
- [ ] The adapter emits write progress from the stream. Example: replaying `write-file.jsonl` gives at least 2 `FileWriteProgress({ toolUseId, path, content })` events with growing `content`, before the `Write`'s `FileWritten`.
- [ ] The draft is pushed only when its closed blocks change. Example: `FileWriteProgress` events whose `content` grows within the first block, then closes it, then grows inside the second, make the client-event store gain exactly one `DraftUpdated({ number: 1, title: "Ownership and borrowing", blocks: [prose] })` for that stretch. A later close gains a second `DraftUpdated` with two blocks. A `Write` outside `lessons/` pushes none.
- [ ] The page shows the draft read-only. Example: after `DraftUpdated` with the title and one prose block, `/dojos/$dojoId/lessons/1` shows:
  - the heading "Ownership and borrowing";
  - the prose;
  - "Your tutor is writing. You can answer once it is published.";
  - no enabled form control.

  The sidebar's lesson item shows a spinner.
- [ ] Stop mid-write drops the draft. Example: the fake scripting `FileWriteProgress` for `lessons/0001-a.md` and then `TurnEnded("interrupted")`, with no `FileWritten`, makes the store gain `DraftDropped({ number: 1 })`, and the page shows "Being agreed" again.
- [ ] Publishing replaces the draft with the lesson. Example: `LessonPublished` after drafts shows the published lesson, with the writing line gone.
- [ ] Smoke: the draft builds up, then publishes. Example: in the built app with `DOJO_FAKE_PROVIDER=1`, after creating a Dojo, the fake writes a 3-block lesson in 6 progress steps and publishes it. The lesson page shows 1, then 2, then 3 blocks with the writing line, then the published lesson without it.

## Verification

- `npm test` covers every criterion but the smoke one
- `npm run smoke` covers the smoke criterion

## Constraints

- `ProviderEvent` gains `FileWriteProgress { toolUseId, path, content }`. The adapter builds it from `stream_event`s whose `delta.type` is `input_json_delta` for a `Write` `tool_use` block, by accumulating `partial_json` and running `extractContent` on it.
- `extractContent` reads `file_path` and `content` from a partial JSON object without a full parse. It handles JSON string escapes, including `\uXXXX`, and drops a trailing incomplete escape. It lives in the Claude adapter's folder as a private helper file of the adapter, tested through the adapter's mapping test and directly.
- The supervisor keeps the draft in its per-Dojo state and runs `parseDraft` on every `FileWriteProgress` under `lessons/`. The draft is dropped when the turn ends with no `FileWritten` for that path, or when the session's scope closes.
- `DraftUpdated` carries the closed blocks as the lesson DTO renders them, with quiz answers hidden as in `getLesson`.
- The fake provider's smoke script lives in `apps/server/src/infrastructure/repositories/provider/fake-scripts/`, and `DOJO_FAKE_PROVIDER=1` plays it after the kickoff, replacing plan 03's one-line reply.

## Interfaces

- Consumes `parseDraft`, from `task-1`.
- Consumes the lesson route, the block components and `LessonPublished`, from `task-3`.
- Consumes `ProviderSession.interrupt` and Stop, from plan 04's `task-1`.
- Consumes `write-file.jsonl`, from plan 03's `task-1`.
- Produces `DraftUpdated` and `DraftDropped`, and the client cache entry `["draft", dojoId, number]`, for plan 11, which serves a draft's closed `custom` blocks.

## Reading context

- `docs/SPEC.md:72` shows the live draft.
- `docs/SPEC.md:239` shows the draft's lifecycle.
- `docs/SPEC.md:287` shows the page turning into the draft.
- `docs/SPEC.md:309` shows that Stop drops the draft.
- `docs/DESIGN.md:99-103` shows `FileWriteProgress` going through `parseDraft`.
- `docs/DESIGN.md:157` shows the incremental reader.
- `docs/prototypes/lesson-cycle.html:375-390` shows the draft page and its writing line.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `extract-content.ts`, `extract-content.test.ts`
- `apps/server/src/infrastructure/repositories/provider/in-memory-provider.repository.ts`, `fake-scripts/smoke.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`, `session.supervisor.test.ts`
- `packages/api-schema/src/dtos/lesson/draft-updated.dto.ts`, `draft-dropped.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/application/queries/lesson/use-draft.query.ts`
- `apps/client/src/ui/components/lesson/DraftLesson.tsx`, `apps/client/src/ui/components/dojo/DojoSidebar.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.tsx`, `dojos.$dojoId.lessons.$number.test.tsx`
- `smoke/lesson-draft.smoke.ts`

## Blocked by

task-3
