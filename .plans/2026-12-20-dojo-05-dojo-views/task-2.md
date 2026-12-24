# Move the interview aside once the mission is saved

While the Dojo has no valid mission, the interview fills the centre. When the tutor saves the first `MISSION.md` that meets its contract, the conversation moves to the chat column with the same thread, the centre becomes the Overview with the mission already in it, and the Mission tile flashes once. The move takes under a second, and is immediate with reduced motion. From then on the Dojo is named after the mission's heading. While the Dojo is planning, the Overview's tiles say what is coming. The sidebar lists the views under the switcher, dimmed until their file exists.

## Acceptance criteria

Tested through the `getMission` and `listDojos` controllers with fakes, and page tests of `/dojos/$dojoId/` with the client fakes and scripted server events.

- [ ] The mission reads as valid, raw or missing. Example: `getMissionController({ dojoId })` gives:
  - `{ status: 200, body: { kind: "valid", name: "Rust para firmware en ESP32", why, successLooksLike, constraints, outOfScope } }` for a valid file;
  - `{ kind: "raw", markdown }` for one that breaks its contract;
  - `{ kind: "missing" }` with no file.
- [ ] The Dojo's name is the mission's heading once it is valid. Example: `listDojosController({})` gives `name: "Rust para firmware en ESP32"` for a Dojo with that valid mission, and its topic for one whose mission is missing or broken.
- [ ] The interview fills the centre until the mission lands. Example: with the mission `missing`, the page shows the thread in the centre and no complementary chat column.
- [ ] The first valid mission moves the conversation aside. Example: with the mission `missing`, a pushed `DojoFileChanged({ file: "mission" })` makes the fake mission valid. Then:
  - the centre shows the Overview with the heading "Rust para firmware en ESP32";
  - the chat column shows the same thread;
  - the Mission tile has the `data-flash` attribute.
- [ ] Reduced motion skips the flash. Example: with `matchMedia("(prefers-reduced-motion: reduce)")` true, the same event shows the Overview with no `data-flash`.
- [ ] The planning Overview says what is coming. Example: with a valid mission, no resources and no records, the Overview shows:
  - "Setting up with your tutor";
  - Resources "Found after the mission.", or "Searching" while the tutor works;
  - References "Written by your tutor as lessons go.";
  - Learning records "What you learn, already know or get wrong, from your first lesson on.";
  - the Lesson 1 tile "Agreed with you in the chat, once the mission and resources are in.".
- [ ] The sidebar dims what doesn't exist yet. Example: with only a valid mission, the sidebar's "Overview" and "Mission" links are enabled, "Resources", "Learning records" and "References" are disabled, and "Lessons" shows "None yet".

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev` with `DOJO_FAKE_PROVIDER=1`, the move takes under a second and the Mission tile's ring flashes once

## Constraints

- The plan's Constraints on routes, `DojoFileChanged` and the copy.
- The move's animation, from `docs/prototypes/create-dojo.html:130-135`:
  - the chat slides out of the centre and the chat column opens with the same thread;
  - the Overview rises in;
  - the Mission tile flashes once with a `--primary` ring;
  - all of it in under 1 s.
- The thread component is the same instance's data in both places: both read `useTranscript(dojoId)`, so nothing is fetched again.
- The Dojo's layout decides between the interview and the three columns from `useMission(dojoId)`: `valid` means three columns.
- The Overview's sub-heading after planning is "<n> learning records". Plan 06 adds the lessons count.

## Interfaces

- Consumes `missionContract`, `MissionRepository` and `DojoFileChanged`, from `task-1`.
- Consumes the Dojo's layout route, `useDojoEvents`, `useTranscript` and `ChatThread`, from plan 03.
- Consumes `AppShell` and its `chat` slot, from plan 01.
- Produces `Api.MissionDto` (`{ kind: "valid", … } | { kind: "raw", markdown } | { kind: "missing" }`), and the client query `useMission(dojoId)` on the key `["mission", dojoId]`, for `task-3`.
- Produces `Overview` in `apps/client/src/ui/components/dojo/Overview.tsx` with one tile slot per file, and `DojoSidebar` in `apps/client/src/ui/components/dojo/DojoSidebar.tsx`, for `task-3`, `task-4`, plan 06 and plan 09.
- Produces `Markdown` in `apps/client/src/ui/components/shared/Markdown.tsx` (GFM, external links to the system browser), for `task-3`, `task-4` and plan 06.

## Reading context

- `docs/SPEC.md:263-270` shows the creation flow's move and the planning tiles.
- `docs/prototypes/create-dojo.html:130-135` shows the decision record.
- `docs/prototypes/create-dojo.html:340-380` shows the planning Overview's tiles and their copy.
- `docs/prototypes/dojo-views.html:145-150` shows the Overview decision.

## Files affected

- `apps/server/src/application/use-cases/files/get-mission.use-case.ts`
- `apps/server/src/application/use-cases/dojo/list-dojos.use-case.ts`
- `apps/server/src/infrastructure/controllers/files/get-mission.controller.ts`, `get-mission.controller.test.ts`
- `apps/server/src/infrastructure/controllers/dojo/list-dojos.controller.test.ts`
- `apps/server/src/infrastructure/routes/files.routes.ts`, `files.routes.test.ts`
- `packages/api-schema/src/dtos/files/mission.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/mission.entity.ts`, `apps/client/src/domain/repositories/files.repository.ts`
- `apps/client/src/infrastructure/repositories/files/ipc-files.repository.ts`, `in-memory-files.repository.ts`, `files.repository.conformance.ts`
- `apps/client/src/application/queries/files/use-mission.query.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/dojo/Overview.tsx`, `DojoSidebar.tsx`, `apps/client/src/ui/components/shared/Markdown.tsx`
- `apps/client/src/routes/dojos.$dojoId.tsx`, `dojos.$dojoId.index.tsx`, `dojos.$dojoId.index.test.tsx`

## Blocked by

task-1
