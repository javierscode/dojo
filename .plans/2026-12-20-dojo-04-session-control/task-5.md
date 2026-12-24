# Resume sessions across quits

Quitting while tutors work asks first: "2 tutors are still working. Quit anyway?". When the learner quits, every session's scope closes, and a turn cut that way reads "Stopped when Dojo quit" in its chat. On the next launch, each Dojo shows its conversation from its own transcript, and its session resumes by its native id the first time it is needed, on a send or a retry. If Claude no longer has that session, Dojo opens a fresh one and gives it the stored history first.

## Acceptance criteria

Tested through `quitPrompt`, the supervisor through `countWorking` and the session use cases with fakes, the runtime's disposal in a test, the Claude adapter's mapping test, and page tests of `/dojos/$dojoId/`.

- [ ] The quit prompt depends on how many tutors work. Example:
  - `quitPrompt(2)` gives `{ message: "2 tutors are still working. Quit anyway?", buttons: ["Quit", "Cancel"] }`;
  - `quitPrompt(1)` gives the message "1 tutor is still working. Quit anyway?";
  - `quitPrompt(0)` gives `null`.
- [ ] The supervisor counts working tutors. Example: with A's tutor mid-turn and B's on the learner's turn, `countWorking` gives `1`.
- [ ] Disposing the runtime marks cut turns. Example: disposing the runtime while A's fake turn is open closes A's session scope, and A's transcript ends with `TurnEnded({ reason: "stopped-on-quit" })`. B's transcript gains nothing. The page shows "Stopped when Dojo quit".
- [ ] Sessions resume lazily. Example: a new runtime over a Dojo whose `dojo.json` has `liveSession.nativeId: "n1"` opens no session at start. Its first `sendMessage` opens one with `spec.resume` `Some("n1")`, and sends the message.
- [ ] A lost session starts fresh with the history. Example: the fake scripting `ResumeFailed` for `resume: "n1"` makes the supervisor open a second session with `spec.resume` `None`. Its first `received` is `{ text: "Earlier conversation:\n\nLearner: Para un ESP32\nTutor: Hola, ¿para qué?" }`, followed by the learner's message. `dojo.json`'s `nativeId` becomes the new session's.
- [ ] The adapter maps a lost resume. Example: a result with `startup_failure_reason: "resume_target_not_found"` gives `ResumeFailed`.

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev`, quitting with ⌘Q while a tutor writes shows the prompt, "Cancel" keeps the app open, and "Quit" closes it; relaunching shows "Stopped when Dojo quit", and the next message continues the conversation

## Constraints

- The plan's Constraints on lazy resume and on the history injection text.
- Main's `before-quit` asks the supervisor's `countWorking`, and calls `event.preventDefault()` while a `dialog.showMessageBox` with `quitPrompt`'s message and buttons is open. "Quit" disposes the runtime and quits. "Cancel" does nothing.
- `quitPrompt` is a pure function in `apps/server/src/infrastructure/electron/quit-prompt.ts`.
- Each session's finalizer appends `TurnEnded({ reason: "stopped-on-quit" })` only when the turn was open, and it runs before the transcript adapter's scope closes.
- The history injection uses the transcript's learner and tutor messages only, without activity, failures or queue events.

## Interfaces

- Consumes `SessionSupervisor.reopen` and `retryTurn`, from `task-3`.
- Consumes `TranscriptRepository`, the supervisor's state and `SessionSpec.resume`, from plan 03.
- Produces `SessionSupervisor.countWorking: Effect<number>`, for plan 09, whose badge counts the Dojos on the learner's turn.
- Produces the `ResumeFailed` provider event.

## Reading context

- `docs/DESIGN.md:110` shows the quit sequence.
- `docs/SPEC.md:61` shows history injection as the fallback.
- `docs/SPEC.md:65` shows the quit rules.

## Files affected

- `apps/server/src/infrastructure/electron/quit-prompt.ts`, `quit-prompt.test.ts`
- `apps/server/src/main.ts`
- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `in-memory-provider.repository.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`, `session.supervisor.test.ts`
- `apps/server/src/infrastructure/controllers/session/send-message.controller.test.ts`
- `packages/api-schema/src/dtos/session/*.dto.ts`
- `apps/client/src/ui/components/chat/ChatThread.tsx`
- `apps/client/src/routes/dojos.$dojoId.index.test.tsx`

## Blocked by

task-3
