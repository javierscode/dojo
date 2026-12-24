# Switch between Dojos

Clicking the switcher card opens a menu of the learner's active Dojos. Each row shows the Dojo's monogram, its name, its phase and its turn. Picking one opens it, and the tutor of the Dojo left behind keeps working. A badge on the switcher's corner counts the other Dojos where it is the learner's turn. The menu ends with "New Dojo" (⌘N), which opens the launcher, and "Settings" (⌘,), which toggles the Settings panel.

## Acceptance criteria

Tested through the `listDojos` controller and the supervisor with fakes (`in-memory-dojo`, the fake provider), and page tests of `/dojos/$dojoId` with the client fakes.

- [ ] `listDojos` gives each Dojo's phase, turn and archived flag. Example: with "Rust" (studying, tutor working) and "Go" (interviewing, learner's turn), `listDojosController()` gives `{ status: 200, body: [{ id: "…", name: "Rust", phase: "studying", turn: "tutor", archived: false }, { …, name: "Go", phase: "interviewing", turn: "learner", archived: false }] }`.
- [ ] The switcher opens the menu. Example: the button with the tooltip "Switch Dojo" opens a menu whose rows read "Rust · Studying" with a spinner and "Go · Interviewing" with a violet dot, then a collapsed "Archived 0", "New Dojo ⌘N" and "Settings ⌘,".
- [ ] Esc and a click outside close the menu. Example: with the menu open, pressing Esc closes it and returns the focus to the switcher. Clicking the centre column also closes it.
- [ ] Picking a Dojo opens it and leaves the other session open. Example: on "Rust", picking "Go" navigates to `/dojos/<go-id>`. The fake provider's store still has Rust's session with `closed: false`, and its tutor's events keep landing in Rust's transcript.
- [ ] The badge counts the other Dojos on the learner's turn. Example: with "Go" and "Python" on the learner's turn and "Rust" open, the badge reads "2" with the tooltip "2 other Dojos are waiting for you". With only "Go", it reads "1" with "1 other Dojo is waiting for you". With none, there is no badge.
- [ ] The badge follows turns live. Example: when Rust's tutor ends its turn while "Go" is open, the badge on Go's switcher goes from no badge to "1".
- [ ] ⌘N opens the launcher. Example: on "Go", pressing ⌘N, or "New Dojo" in the menu, navigates to `/`, which shows "What do you want to learn?".
- [ ] "Settings" toggles the panel. Example: clicking "Settings" in the menu closes the menu and opens the Settings panel.

## Verification

- `npm test` covers every criterion
- In `npm run dev`, with two Dojos, send a message in one, switch to the other while its tutor works, and see the first one's spinner in the menu turn into a violet dot

## Constraints

- The plan's Constraints on `listDojos`, the turn markers and the strings.
- Switching Dojos closes no session scope. The supervisor keeps one scope per Dojo until it is archived or the app quits.
- `TurnChanged` events update `["dojos"]` with `setQueryData`, so the menu and the badge follow turns without a refetch.

## Interfaces

- Consumes `DojoSwitcherCard`, `Monogram`, `useDojos()` and `useCreateDojo()`, from plan 03's `task-3`.
- Consumes `SessionSupervisor.turn`, from plan 03's `task-4`, and `SessionSupervisor.countWorking`, from plan 04's `task-5`.
- Consumes `DojoSidebar`, from plan 05's `task-2`, and `useSetSettingsPanel()`, from plan 02's `task-2`.
- Produces `DojoSwitcherMenu` in `apps/client/src/ui/components/dojo/DojoSwitcherMenu.tsx`, with a row slot for the hover action, for `task-2`.
- Produces `archived` on `Api.DojoDto`, for `task-2`.

## Reading context

- `docs/SPEC.md:63` and `docs/SPEC.md:249-256` show the switcher, the menu and the badge.
- `docs/SPEC.md:103` shows phase and turn together.
- `docs/prototypes/sidebar.html:161-166` shows the decision record.
- `docs/prototypes/sidebar.html:255-290` shows the menu, the switcher and the badge.

## Files affected

- `apps/server/src/domain/entities/dojo.entity.ts`, `dojo.entity.test.ts`
- `apps/server/src/application/use-cases/dojo/list-dojos.use-case.ts`
- `apps/server/src/infrastructure/controllers/dojo/list-dojos.controller.ts`, `list-dojos.controller.test.ts`
- `apps/server/src/infrastructure/repositories/dojo/fs-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `packages/api-schema/src/dtos/dojo/dojo.dto.ts`
- `apps/client/src/domain/entities/dojo.entity.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/dojo/DojoSwitcherCard.tsx`, `DojoSwitcherMenu.tsx`, `SwitcherBadge.tsx`, `DojoSidebar.tsx`
- `apps/client/src/routes/dojos.$dojoId.tsx`, `dojos.$dojoId.test.tsx`

## Blocked by

none
