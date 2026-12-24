# Say why a turn failed and retry it

When a turn fails for a reason other than auth, it ends there, and the chat says why in plain words: "You've hit your usage limit until 18:00", "Lost connection" or "Your tutor stopped unexpectedly", with "Try again". Answers are kept and the composer stays enabled. "Try again" resumes the session by its native id and asks the tutor to continue where it left off.

## Acceptance criteria

Tested through the Claude adapter's mapping test (fixtures built from the SDK's message shapes), the `retryTurn` controller with fakes, and page tests of `/dojos/$dojoId/` with scripted server events.

- [ ] The adapter names each failure. Example:
  - an assistant message with `error: "authentication_failed"` gives `TurnEnded({ reason: "failed", kind: "auth" })`;
  - a `rate_limit_event` with `status: "rejected"` and `resetsAt` at 18:00 local gives `kind: "usage-limit"` with that `retryAt`;
  - a `system/api_retry` with `attempt === max_retries` followed by a failed result gives `kind: "connection"`;
  - a result with `subtype: "error_during_execution"` and no other sign gives `kind: "crash"`.
- [ ] The failure is kept in the transcript and shown in plain words. Example: the fake scripting `TurnEnded({ reason: "failed", kind: "usage-limit", retryAt: 2026-12-20T18:00 local })` makes `getTranscript` end with `{ kind: "failure", failure: "usage-limit", retryAt: "2026-12-20T18:00:00…" }`. The page shows "You've hit your usage limit until 18:00" and a "Try again" button.
- [ ] Each kind has its line. Example: `kind: "connection"` shows "Lost connection", and `kind: "crash"` shows "Your tutor stopped unexpectedly". Both show "Try again", and the composer stays enabled.
- [ ] "Try again" resumes and nudges. Example: `retryTurnController({ dojoId })` after a failure gives `{ status: 200, body: {} }`. The failed session's scope is closed, and the provider store gains a session with `spec.resume` `Some("n1")` whose `received` is `[{ text: "Please continue where you left off." }]`.
- [ ] Retry needs a failed turn. Example: on the learner's turn with no failure as the last item, it gives `{ status: 409, body: { _tag: "NothingToRetry" } }`.
- [ ] Auth failures are left to Reconnect. Example: `kind: "auth"` shows no "Try again". Task 4 handles it.

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on `TurnEnded`'s failure kinds, the retry text and the new strings.
- The time in "until HH:mm" is formatted in the Mac's local time zone, 24-hour, and always two digits each.
- A failed session's scope is closed when the failure arrives, so no CLI lingers. The `liveSession`'s `nativeId` stays, for the retry to resume.
- The mapping tests build SDK messages inline from the shapes in `sdk.d.ts`, because the failures can't be recorded on demand.

## Interfaces

- Consumes `ProviderEvent.TurnEnded`, `SessionSpec.resume` and the fake, from plan 03's `task-2`.
- Consumes the supervisor, `TranscriptRepository` and `ChatThread`, from plan 03's `task-4`.
- Produces `TurnEnded`'s `{ reason: "failed"; kind: "auth" | "usage-limit" | "connection" | "crash"; message: string; retryAt: Option<Date> }`, and the transcript item `{ kind: "failure", failure, retryAt }`, for `task-4`.
- Produces `SessionSupervisor.reopen(dojoId, options: { resume: Option<SessionNativeId>; firstMessage: Option<TutorMessage> })`, for `task-4` and `task-5`.

## Reading context

- `docs/SPEC.md:62-66` shows the failure rules.
- `node_modules/@anthropic-ai/claude-agent-sdk/sdk.d.ts` declares `SDKAssistantMessage.error`, `SDKRateLimitEvent`, `SDKAPIRetryMessage` and `SDKResultMessage`. Search it by those names.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `in-memory-provider.repository.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/session/retry-turn.use-case.ts`
- `apps/server/src/application/exceptions/session/nothing-to-retry.exception.ts`
- `apps/server/src/infrastructure/controllers/session/retry-turn.controller.ts`, `retry-turn.controller.test.ts`
- `apps/server/src/infrastructure/routes/session.routes.ts`
- `packages/api-schema/src/dtos/session/*.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/transcript.entity.ts`
- `apps/client/src/application/mutations/session/use-retry-turn.mutation.ts`
- `apps/client/src/ui/components/chat/FailureNotice.tsx`, `ChatThread.tsx`
- `apps/client/src/routes/dojos.$dojoId.index.test.tsx`

## Blocked by

task-1
