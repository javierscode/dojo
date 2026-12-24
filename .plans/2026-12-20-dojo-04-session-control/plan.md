# Plan for session control

## Scope

The learner controls the tutor's session. They can:
- keep writing while the tutor works: messages show as "Queued", can be deleted until they go, and reach the tutor when its turn ends;
- stop a turn with Stop or ⌘., which sends the queue at once;
- pick the model and its effort from one chip in the composer, applied from the tutor's next turn, with each Dojo remembering its last choice.

When a turn fails, the chat says why in plain words:
- a usage limit, a lost connection or a crash comes with "Try again";
- an auth failure disables the composer and offers "Reconnect", which opens the Settings panel and closes it once a check passes.

Switching connections moves live sessions to the new credentials from their next turn. Quitting while tutors work asks first, and a cut turn reads "Stopped when Dojo quit". A Dojo's session resumes by its native id when it is next needed, and if Claude has lost that session, a fresh one starts with the stored history.

This is the fourth of eleven stacked plans. Its branch starts from plan 03's (`tutor-session`).

## Out of scope

- Dropping a lesson draft on Stop: plan 06's `task-4`, once drafts exist.
- Sessions per lesson, and "Next lesson": plan 07.
- A provider other than Claude. The model menu's header names "Claude" and its footer says "More providers later".

## Constraints

- New channels:
  - `session.deleteQueued`, `session.stop`, `session.retry`
  - `dojo.setModelAndEffort`
  - `connection.listModels`
- The provider port gains `interrupt`, `setModel(model: ModelId)` and `setEffort(effort: Option<Effort>)` on `ProviderSession`, as `docs/DESIGN.md:113-131` sets them.
  - The Claude adapter maps them onto `interrupt()`, `setModel()` and `applyFlagSettings({ effortLevel })`.
  - `None` becomes `effortLevel: null`, the model's default.
- `SessionSpec`'s `model`, `effort` and `resume` are filled from `dojo.json`. A new session passes `model` and `effort` only when set; "Default" sends no effort.
- `TurnEnded`'s `failed` reason carries `kind: "auth" | "usage-limit" | "connection" | "crash"`, a `message`, and `retryAt: Option<Date>`. The Claude adapter maps:
  - `kind: "auth"`: an assistant message whose `error` is `authentication_failed` or `oauth_org_not_allowed`;
  - `kind: "usage-limit"`, with `retryAt` from `resetsAt`: a `rate_limit_event` with `status: "rejected"`;
  - `kind: "connection"`: a `system/api_retry` that runs out of retries, or a network failure;
  - `kind: "crash"`: any other failed result.
- A `ResumeFailed` provider event maps the SDK's `resume_target_not_found`.
- `dojo.json` gains `model: string | null` and `effort: "low" | "medium" | "high" | "xhigh" | "max" | null`. Its `version` stays 1, since plan 03 already wrote both fields as `null`.
- Texts the app sends to the session:
  - Retry: `Please continue where you left off.`
  - History injection, as the first message of a fresh session: `Earlier conversation:` and a blank line, then one line per message, `Learner: <text>` or `Tutor: <text>`, in order.
- UI strings come from `docs/prototypes/model-effort.html` and `docs/prototypes/first-run.html`, plus these new ones:
  - "Lost connection"
  - "Your tutor stopped unexpectedly"
  - "The API key was rejected. Your answers are saved."
  - "You've hit your usage limit until <HH:mm>", in 24-hour local time
  - "<n> tutors are still working. Quit anyway?", or "1 tutor is still working. Quit anyway?", with the buttons "Quit" and "Cancel"
  - "Stopped when Dojo quit"
- Sessions resume lazily: a Dojo whose `liveSession.nativeId` is set opens its session again, with `resume`, on its first send or retry after a launch, not when the app starts.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Queue messages and stop the turn](task-1.md) | — | M | replaces plan 03's 409 while the tutor works |
| 2 | [Choose the model and effort](task-2.md) | — | M | independent of the queue |
| 3 | [Say why a turn failed and retry it](task-3.md) | 1 | S | prefactor: the failure kinds task 4 builds on; after task 1, since both change how the supervisor ends a turn |
| 4 | [Reconnect after an auth failure](task-4.md) | 3 | M | needs the `auth` failure kind |
| 5 | [Resume sessions across quits](task-5.md) | 3 | M | lazy resume reuses the retry's reopening |
