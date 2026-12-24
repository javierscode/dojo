# Reconnect after an auth failure

When a session fails to authenticate, the chat says "Your tutor can't connect to Claude", why, and that the learner's answers are saved. The composer is disabled with "Reconnect to keep talking", and the chat offers "Reconnect". Reconnect opens the Settings panel with the problem on top and "Check again". The panel closes itself once a check passes, and the chat shows "Reconnected with your <method>" and goes on. Any change of connection, whether a reconnect or a switch in Settings, moves each live session to the new credentials: it reopens by its native id from its next turn.

## Acceptance criteria

Tested through page tests of `/dojos/$dojoId/` with the client fakes and scripted server events, `settings-panel.state.test.ts`, and the `useConnection` and `saveApiKey` controllers with the supervisor and the provider fake.

- [ ] An auth failure blocks the composer and offers Reconnect. Example: with the Claude Code login in use, a pushed failure with `failure: "auth"` shows:
  - "Your tutor can't connect to Claude";
  - "The Claude Code login on this Mac has expired. Your answers are saved.";
  - a "Reconnect" button;
  - a disabled composer with the placeholder "Reconnect to keep talking".

  With the API key in use, the second line is "The API key was rejected. Your answers are saved."
- [ ] Reconnect opens the panel on the problem. Example: pressing "Reconnect" opens the region "Reconnect Claude", with "Your tutor stopped mid-conversation. Fix the connection and it picks up where it left off.". The card in use shows "The login on this Mac has expired", "Open Terminal, run `claude` and sign in again, then check." and "Check again". Esc does not close it.
- [ ] A passing check closes the panel and the chat goes on. Example: pressing "Check again" with the fake finding the login closes the panel. The chat shows "Reconnected with your Claude Code login", and the composer is enabled with "Ask your tutor…".
- [ ] The reconnect panel state. Example: `open({ status: "closed" }, "reconnect")` gives `{ status: "open", mode: "reconnect" }`, `close` returns it unchanged, and `checkPassed` gives `{ status: "closed" }`.
- [ ] A connection change reopens live sessions with the new credentials. Example: Dojo A's session `n1` is open with the Claude Code login and on the learner's turn. Then `useConnectionController({ method: "api-key" })` with a stored key that passes:
  - closes the session's scope;
  - and makes A's next send open a session with `spec.resume` `Some("n1")` and `spec.credentials` `{ method: "api-key", … }`.
- [ ] A session mid-turn moves after its turn. Example: with A's tutor working, the same switch leaves the session open until the fake's `TurnEnded("completed")`, and only then closes its scope. A's next send resumes `n1` with the API key.

## Verification

- `npm test` covers every criterion

## Constraints

- Strings from `docs/prototypes/first-run.html:280-320`, plus the plan's new "The API key was rejected. Your answers are saved."
- The settings panel state gains the mode `reconnect` and the transition `checkPassed`. A passing check in `reconnect` mode closes the panel; in `settings` mode it leaves the panel open.
- After a successful reconnect, the failed turn is not retried. The learner's next message goes to the resumed session.
- The supervisor learns of a connection change through `SessionSupervisor.connectionChanged()`. `saveApiKey` and `useConnection` call it once they have saved.

## Interfaces

- Consumes the `auth` failure kind and `SessionSupervisor.reopen`, from `task-3`.
- Consumes `useSetSettingsPanel()`, `SettingsPanel`, `useCheckClaudeCodeLogin()`, `useApplyConnection()` and the `saveApiKey` and `useConnection` use cases, from plan 02.
- Produces `SessionSupervisor.connectionChanged(): Effect<void>`.

## Reading context

- `docs/prototypes/first-run.html:280-320` shows the chat's failure notice, the composer's disabled state and the reconnect panel.
- `docs/SPEC.md:52` shows that a switch resumes the live session with the new credentials.
- `docs/SPEC.md:262` shows the Reconnect rules.

## Files affected

- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/connection/save-api-key.use-case.ts`, `use-connection.use-case.ts`
- `apps/server/src/infrastructure/controllers/connection/save-api-key.controller.test.ts`, `use-connection.controller.test.ts`
- `apps/client/src/domain/states/settings-panel.state.ts`, `settings-panel.state.test.ts`
- `apps/client/src/ui/components/chat/FailureNotice.tsx`, `Composer.tsx`, `ChatThread.tsx`
- `apps/client/src/ui/components/settings/SettingsPanel.tsx`, `ClaudeCodeLoginCard.tsx`, `ApiKeyCard.tsx`
- `apps/client/src/routes/dojos.$dojoId.tsx`, `dojos.$dojoId.index.test.tsx`

## Blocked by

task-3
