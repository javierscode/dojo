# Create a Dojo from the launcher

The learner types a topic in the launcher and presses ↵ or Start. Main creates the Dojo's folder and `dojo.json`, and the session supervisor opens the Dojo's first session with the `teach` system prompt and sends the kickoff. The app moves to the Dojo's page, where the mission interview fills the centre column at reading width, with no chat column. The sidebar's switcher card shows the Dojo under the topic as typed, with its phase and turn. With no Dojo yet, the sidebar holds a "New Dojo" card. With Dojos, the app opens on the newest one when it starts, and `/` always shows the launcher.

## Acceptance criteria

Tested through the `createDojo` and `listDojos` controllers with fakes (`in-memory-dojo`, `in-memory-provider`, `TestClock`), the `DojoRepository` conformance suite (file-system adapter on a fresh temporary directory, and the fake), page tests of `/` and `/dojos/$dojoId/`, and a smoke test with `DOJO_FAKE_PROVIDER=1`.

- [ ] Creating a Dojo opens its first session with the kickoff. Example: with `TestClock` at 2026-12-20, `createDojoController({ topic: "Rust para firmware" })` gives `{ status: 201, body: { id, name: "Rust para firmware", phase: "planning", turn: "tutor" } }`. The Dojo store holds that Dojo with `topic: "Rust para firmware"`, and the provider store holds one session:
  - its `spec.cwd` is `<root>/<id>`;
  - its `spec.systemPrompt` is the `teach` prompt;
  - its `received` is `[{ text: "Today is 2026-12-20. This is the learner's first session, so there are no earlier lessons.\nThe learner wants to learn: Rust para firmware" }]`.
- [ ] An empty topic creates nothing. Example: `{ topic: "   " }` gives `{ status: 400, body: { _tag: "InvalidRequest" } }`, and the Dojo and provider stores stay empty.
- [ ] Dojos list newest first. Example: after creating "A", then "B" one second later, `listDojosController({})` gives `{ status: 200, body: [{ name: "B", … }, { name: "A", … }] }`.
- [ ] The file-system adapter keeps `dojo.json` versioned. Example: saving a Dojo writes `<root>/<id>/.dojo/dojo.json` with `"version": 1`, and listing skips, with a warning in the log, a folder whose `dojo.json` has `"version": 2` or is not JSON, and still lists the other Dojos.
- [ ] The launcher creates the Dojo and opens it. Example: at `/` with no Dojos, typing "Rust" and pressing ↵:
  - navigates to `/dojos/<id>/`;
  - shows the interview in the centre with the composer placeholder "Answer your tutor…" and no chat column;
  - shows the switcher card with the monogram "R", the name "Rust" and "Planning, tutor is working".
- [ ] The launcher's keys. Example: Shift+↵ adds a new line instead of starting, and the Start button (tooltip "Start (↵)") is disabled while the box is empty.
- [ ] With no Dojo, the sidebar invites one. Example: at `/` with no Dojos, the sidebar shows "New Dojo", "No Dojos yet", "Pick a topic to start" and "⌘N". Above the launcher's sub-text it shows "Each Dojo is one topic you learn with a tutor.".
- [ ] With Dojos, the app opens on the newest. Example: launching with Dojos "A" and then "B" lands on B's page. Navigating to `/` after that shows the launcher, so plan 09's ⌘N can open it.
- [ ] Smoke: creating a Dojo writes its folder. Example: in the built app with `DOJO_FAKE_PROVIDER=1`, typing "Sourdough" and pressing ↵ shows "Answer your tutor…", and `<userData>/dojos/<id>/.dojo/dojo.json` exists with `"topic": "Sourdough"`.

## Verification

- `npm test` covers every criterion but the smoke one
- `npm run smoke` covers the smoke criterion
- Reviewer judgement: `teach.prompt.md` keeps the `teach` pedagogy and drops `assets/` and HTML lessons, as `docs/SPEC.md:53` says

## Constraints

- The plan's Constraints on storage, `dojo.json`, the kickoff text, the `teach` prompt and the supervisor.
- `DOJO_FAKE_PROVIDER=1` makes `app.layer.ts` use the provider fake, scripted to reply "Hi! What do you want to learn this for?" and end its turn. It is read only when the app is unpackaged.
- The supervisor's `start(dojo)` opens the session in a scope it owns, stores the handle in its `Ref`, saves `liveSession` (`id`, `nativeId: null`) in `dojo.json`, and sends the kickoff. Task 4 consumes the events.
- A Dojo's name is its topic until plan 05 reads it from `MISSION.md`. Its phase is `planning` until plan 06 derives it. Its turn is `tutor` from the kickoff until the turn ends.
- The monogram is the name's first letter, on a hue derived from the id: the first 8 hex digits of the id, modulo 360. Light: background `oklch(0.92 0.05 <h>)`, text `oklch(0.42 0.13 <h>)`. Dark: `oklch(0.34 0.07 <h>)` and `oklch(0.9 0.08 <h>)`.
- Launcher copy, from `docs/prototypes/create-dojo.html`: "What do you want to learn?", "Say it in your own words, in any language. Your tutor starts by asking what you want it for.", and the placeholder "A topic, a skill or a question".

## Interfaces

- Consumes `ProviderRepository.open`, the fake's `script()` and its store, from `task-2`.
- Consumes `ConnectionRepository` from plan 02, to build the session's `Credentials`.
- Consumes `AppShell` from plan 01, and the launcher and its locked state from plan 02.
- Produces the `Dojo` entity (`id: DojoId`, `topic: DojoTopic`, `liveSession: Option<LiveSession>`, `createdAt`), `DojoRepository` with `list`, `get(id): Effect<Option<Dojo>>` and `save(dojo)`, and its adapters, for `task-4` and every later plan.
- Produces `SessionSupervisor` in `apps/server/src/application/supervisors/session/session.supervisor.ts`, with `start(dojo: Dojo): Effect<void, InfrastructureException>`, for `task-4`.
- Produces the DTOs `Api.CreateDojoRequestDto` (`{ topic }`) and `Api.DojoDto` (`{ id, name, phase, turn }`), and the client queries and mutations `useDojos()` and `useCreateDojo()`, for `task-4` and plan 09.
- Produces the route files `apps/client/src/routes/dojos.$dojoId.tsx` (the Dojo's layout) and `apps/client/src/routes/dojos.$dojoId.index.tsx`, for `task-4` and plan 05.
- Produces `DojoSwitcherCard` in `apps/client/src/ui/components/dojo/DojoSwitcherCard.tsx` and `Monogram` in `apps/client/src/ui/components/dojo/Monogram.tsx`, for plan 09.

## Reading context

- `docs/SPEC.md:263-270` shows the creation rules.
- `docs/SPEC.md:76-78` shows the kickoff.
- `docs/SPEC.md:338-345` shows the creation flow.
- `docs/prototypes/create-dojo.html:130-135` shows the decision record.
- `docs/prototypes/create-dojo.html:225-340` shows the launcher, the empty sidebar card and the interview layout.
- `docs/prototypes/sidebar.html:161-166` shows the switcher card's anatomy.
- `docs/DESIGN.md:88-111` shows the supervisor's construction and rules.

## Files affected

- `apps/server/src/domain/entities/dojo.entity.ts`, `dojo.entity.test.ts`
- `apps/server/src/domain/value-objects/dojo-id.vo.ts`, `dojo-topic.vo.ts`, `session-id.vo.ts`, and their tests
- `apps/server/src/domain/repositories/dojo.repository.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`, `teach.prompt.md`
- `apps/server/src/application/use-cases/dojo/create-dojo.use-case.ts`, `list-dojos.use-case.ts`
- `apps/server/src/infrastructure/controllers/dojo/create-dojo.controller.ts`, `list-dojos.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/dojo.routes.ts`, `dojo.routes.test.ts`
- `apps/server/src/infrastructure/repositories/dojo/fs-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`, and their tests
- `apps/server/src/infrastructure/app.layer.ts`, `apps/server/src/main.ts`
- `packages/api-schema/src/dtos/dojo/create-dojo-request.dto.ts`, `dojo.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/dojo.entity.ts`, `apps/client/src/domain/repositories/dojo.repository.ts`
- `apps/client/src/infrastructure/repositories/dojo/ipc-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `apps/client/src/application/queries/dojo/use-dojos.query.ts`, `apps/client/src/application/mutations/dojo/use-create-dojo.mutation.ts`
- `apps/client/src/ui/components/launcher/Launcher.tsx`, `apps/client/src/ui/components/dojo/DojoSwitcherCard.tsx`, `Monogram.tsx`, `NewDojoCard.tsx`
- `apps/client/src/routes/index.tsx`, `index.test.tsx`, `dojos.$dojoId.tsx`, `dojos.$dojoId.index.tsx`, `dojos.$dojoId.index.test.tsx`
- `smoke/create-dojo.smoke.ts`

## Blocked by

task-2
