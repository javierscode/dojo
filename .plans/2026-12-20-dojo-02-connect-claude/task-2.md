# Lock the launcher until Claude is connected

Until a Claude connection is in use, the launcher stays locked: its box is disabled with the placeholder "Connect Claude first", the model chip says "No model yet", and the Settings panel is docked on the right as "Connect Claude", with no close button. It offers "Claude Code login" and "API key", neither selected, and a disabled "Continue". Once a connection is in use, the panel starts closed and the launcher is enabled. From then on, Dojo › Settings… in the app menu (⌘,) opens and closes the panel as "Claude", with "In use" on the card in use, and Esc closes it. Connecting itself comes in tasks 3 and 4.

## Acceptance criteria

Tested through page tests of `/` with the client fakes (`in-memory-connection` and `in-memory-server-event`), and through `settings-panel.state.test.ts`.

- [ ] With nothing in use, the launcher is locked and the panel can't close. Example: the fake connection `{ inUse: null, hasApiKey: false }` gives:
  - a disabled textbox with placeholder "Connect Claude first";
  - "No model yet" in the chip;
  - a region "Connect Claude" with the text "Your tutor runs on Claude. Choose how it signs in.";
  - radios "Claude Code login" and "API key", both unchecked;
  - a disabled "Continue", and no button named "Close".
- [ ] Esc doesn't close the first-run panel. Example: with the same fake, pressing Esc leaves the region "Connect Claude" open.
- [ ] With a connection in use, the panel starts closed and the launcher is open. Example: the fake connection `{ inUse: "api-key", hasApiKey: true }` gives an enabled textbox with placeholder "A topic, a skill or a question" and no Settings region.
- [ ] The menu's toggle opens Settings, with the connection in use marked. Example: with that fake, emitting `{ _tag: "SettingsToggleRequested" }` on the fake `app` topic shows the region "Claude", with "How your tutor signs in to Claude." and "In use" on the "API key" card.
- [ ] The toggle and Esc close Settings. Example: emitting the event again, or pressing Esc, removes the region "Claude".
- [ ] The panel state rules. Example: `close({ status: "open", mode: "first-run" })` returns it unchanged, while `close({ status: "open", mode: "settings" })` gives `{ status: "closed" }`.

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev` with an empty `userData`, the app opens locked, and with `connection.json` holding `"inUse": "api-key"`, ⌘, and Dojo › Settings… toggle the panel

## Constraints

- Strings, layout and the 400px panel width come from `docs/prototypes/first-run.html`:
  - first run: "Connect Claude", "Your tutor runs on Claude. Choose how it signs in.", "You can change this later in Settings (⌘,)."
  - settings: "Claude", "How your tutor signs in to Claude.", "A change applies once its check passes."
  - card descriptions: "Use the account you signed in to Claude Code with on this Mac." and "Pay as you go with a key from the Anthropic Console."
  - close button tooltip: "Close (Esc or ⌘,)"
  - chip tooltip: "Connect Claude to choose a model"
- Main's app menu has a "Dojo" menu with a "Settings…" item, accelerator `CmdOrCtrl+,`. Its click publishes `SettingsToggleRequested` on the topic `app` through `ClientEventRepository`.
- The panel state lives in `apps/client/src/domain/states/settings-panel.state.ts`: `{ status: "closed" } | { status: "open"; mode: "first-run" | "settings" }`. `close` returns the state unchanged in `first-run`. Plan 04 adds a `reconnect` mode.
- The selective context `apps/client/src/application/contexts/settings/settings-panel.context.ts` holds it. The root route mounts its provider and opens it in `first-run` mode when `useConnection()` gives `inUse: null`.
- `use-app-events.subscription.ts` subscribes to the `app` topic, decodes each event with its DTO, and applies `toggle` to the panel state.

## Interfaces

- Consumes `useConnection()`, the client port `ServerEventRepository` and its fake, and `ClientEventRepository` with `publish(topic, event)`, from `task-1`.
- Consumes `AppShell` with its `chat` slot, from plan 01's `task-3`. The panel renders in that slot.
- Produces `SettingsPanel` in `apps/client/src/ui/components/settings/SettingsPanel.tsx`, with one card per method and a slot for each card's check UI, for `task-3` and `task-4`.
- Produces `useSettingsPanel()` and `useSetSettingsPanel()`, with the transitions `open(mode)`, `close` and `toggle`, for `task-3`, `task-4` and plan 04.
- Produces the event DTO `Api.SettingsToggleRequestedDto`, a `Schema.TaggedStruct("SettingsToggleRequested", {})`.

## Reading context

- `docs/prototypes/first-run.html:133-135` shows the decision record.
- `docs/prototypes/first-run.html:200-320` shows the panel's markup, the copy per mode, the locked launcher and the `canContinue` rule.
- `docs/SPEC.md:257-262` shows the Connecting Claude rules.
- `docs/DESIGN.md:191-203` shows that Settings is a selective context over any route, not a route.
- `docs/DESIGN.md:204-209` shows the subscription role.

## Files affected

- `apps/server/src/infrastructure/electron/app-menu.ts`
- `apps/server/src/main.ts`
- `packages/api-schema/src/dtos/app/settings-toggle-requested.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/states/settings-panel.state.ts`, `apps/client/src/domain/states/settings-panel.state.test.ts`
- `apps/client/src/application/contexts/settings/settings-panel.context.ts`
- `apps/client/src/application/subscriptions/app/use-app-events.subscription.ts`
- `apps/client/src/ui/components/settings/SettingsPanel.tsx`, `apps/client/src/ui/components/settings/ConnectionCard.tsx`
- `apps/client/src/ui/components/launcher/Launcher.tsx`
- `apps/client/src/routes/__root.tsx`, `apps/client/src/routes/index.tsx`, `apps/client/src/routes/index.test.tsx`
- `packages/ui/src/components/` (the shadcn `radio-group` and `input`, added with `shadcn add`)

## Blocked by

task-1
