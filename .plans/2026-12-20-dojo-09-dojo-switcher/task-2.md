# Archive and restore Dojos

Hovering a Dojo in the switcher's menu shows "Archive" in place of its phase. Archiving needs no confirmation: the Dojo leaves the list, its tutor's turn stops, and a toast offers Undo for 6 seconds. ⌘Z undoes while the toast shows. "Archived" lists the archived Dojos. Hovering one shows "Restore", which brings it back as it was. Its session reopens the next time the learner uses it.

## Acceptance criteria

Tested through the `archiveDojo` and `restoreDojo` controllers and the supervisor with fakes (`in-memory-dojo`, the fake provider), the `fs-dojo` conformance suite, and page tests of `/dojos/$dojoId` with the client fakes.

- [ ] Archiving sets the flag and stops the session. Example: with "Rust" mid-turn, `archiveDojoController({ dojoId })` gives `{ status: 200 }`. `dojo.json` then holds `"archived": true`, the fake provider's store has Rust's session with `closed: true`, and `listDojos` gives Rust with `archived: true`.
- [ ] Archiving keeps every file. Example: after archiving, the Dojo's folder holds the same files, with the same contents, as before, `dojo.json` aside.
- [ ] Restoring clears the flag and reopens lazily. Example: `restoreDojoController({ dojoId })` gives `{ status: 200 }` and `"archived": false`. The fake provider opens no session until the learner sends a message in Rust, and then opens one resuming the stored native id.
- [ ] An unknown Dojo is refused. Example: `archiveDojoController({ dojoId: "missing" })` gives `{ status: 404, body: { _tag: "DojoNotFound" } }`.
- [ ] Hovering a row shows "Archive". Example: hovering "Go · Interviewing" replaces "Interviewing" with a button "Archive".
- [ ] Archiving shows a toast with Undo. Example: clicking "Archive" on "Go" removes it from the list, and shows a toast "Go" · "Archived" with a button "Undo" (tooltip "Undo (⌘Z)"). After 6 seconds the toast is gone.
- [ ] Undo restores. Example: clicking "Undo", or pressing ⌘Z while the toast shows, puts "Go" back in the list. Pressing ⌘Z after the toast is gone does nothing.
- [ ] Archived Dojos can be restored from the menu. Example: "Archived 1" expands to "Go". Hovering it shows "Restore", and clicking it moves "Go" back to the active list.
- [ ] Archiving the open Dojo moves away from it. Example: on "Go", archiving "Go" navigates to the newest active Dojo, `/dojos/<rust-id>`. With no active Dojo left, it navigates to `/`.

## Verification

- `npm test` covers every criterion
- In `npm run dev`, archive a Dojo while its tutor works, undo, and send a message: the tutor answers in the same session

## Constraints

- The plan's Constraints on `dojo.json`, the channels and the strings.
- Archiving closes the Dojo's session scope in the supervisor, which interrupts the turn as plan 04's stop does. The transcript records the turn as stopped.
- Restoring opens no session. The supervisor reopens it with `reopen`, resuming the stored native id, on the next message.
- The toast is a client state with one entry at a time. A second archive replaces the first toast.

## Interfaces

- Consumes `DojoSwitcherMenu` and its row slot, and `archived` on `Api.DojoDto`, from `task-1`.
- Consumes `SessionSupervisor.reopen`, from plan 04's `task-3`.
- Produces `SessionSupervisor.close(dojoId): Effect<void>`, `Dojo.archive()` and `Dojo.restore()`.
- Produces `Api.ArchiveDojoRequestDto` and `Api.RestoreDojoRequestDto`, and the client mutations `useArchiveDojo()` and `useRestoreDojo()`.

## Reading context

- `docs/SPEC.md:66` shows that archiving stops the turn first.
- `docs/SPEC.md:255-256` shows archiving, the toast and restoring.
- `docs/SPEC.md:326` shows ⌘Z.
- `docs/prototypes/sidebar.html:255-290` shows the archive button (260), the toast (264) and the archived list.

## Files affected

- `apps/server/src/domain/entities/dojo.entity.ts`, `dojo.entity.test.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/dojo/archive-dojo.use-case.ts`, `restore-dojo.use-case.ts`
- `apps/server/src/infrastructure/controllers/dojo/archive-dojo.controller.ts`, `restore-dojo.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/dojo.routes.ts`, `dojo.routes.test.ts`
- `apps/server/src/infrastructure/repositories/dojo/fs-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `packages/api-schema/src/dtos/dojo/archive-dojo-request.dto.ts`, `restore-dojo-request.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/dojo.repository.ts`
- `apps/client/src/infrastructure/repositories/dojo/ipc-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `apps/client/src/application/mutations/dojo/use-archive-dojo.mutation.ts`, `use-restore-dojo.mutation.ts`
- `apps/client/src/domain/states/toast.state.ts`
- `apps/client/src/ui/components/dojo/DojoSwitcherMenu.tsx`, `ArchiveToast.tsx`
- `apps/client/src/routes/dojos.$dojoId.test.tsx`

## Blocked by

task-1
