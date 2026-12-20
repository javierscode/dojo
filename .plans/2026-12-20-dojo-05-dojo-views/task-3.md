# Show the Mission and Resources views

Mission and Resources open from the sidebar as full pages in the centre. Mission reads like a document: why the learner wants this, then "Success looks like", "Constraints" and "Out of scope". Resources groups its sources under "To learn from" and "People to ask", labels the primary source, and ends with what is still missing. The Overview's Resources tile lists the sources with "See all". A file that breaks its contract still shows, as plain Markdown. Each view ends with a note that the tutor keeps it up to date and that changes go through the chat.

## Acceptance criteria

Tested through the `getResources` controller with fakes, and page tests of `/dojos/$dojoId/mission`, `/dojos/$dojoId/resources` and `/dojos/$dojoId/` with the client fakes.

- [ ] Resources parse to their groups. Example: `getResourcesController({ dojoId })` on the `RESOURCES.md` in `docs/SPEC.md:186-193` gives `{ status: 200, body: { kind: "valid", toLearnFrom: [{ title: "The Rust Book, ch. 4–10", url: "https://doc.rust-lang.org/book/", primary: true, note: "why it is here and how to use it." }], peopleToAsk: [{ title: "Rust Embedded on Matrix", url: "https://matrix.to/#/#rust-embedded:matrix.org", primary: false, note: "…" }], stillMissing: "A paragraph on what the tutor couldn't find yet." } }`.
- [ ] Mission reads as a document. Example: the Mission page with a valid mission shows its why, then the headings "Success looks like", "Constraints" and "Out of scope" with their items, and ends with "Your tutor keeps your mission up to date. To change something, select it and ask in the chat.".
- [ ] Resources read grouped. Example: the Resources page shows:
  - "2 sources your tutor has vetted";
  - the groups "To learn from" and "People to ask";
  - a "Primary source" badge on "The Rust Book, ch. 4–10";
  - a "Still missing." note with its paragraph;
  - the footer "Your tutor keeps your resources up to date. To change something, select it and ask in the chat.".
- [ ] Source links open in the system browser. Example: clicking "The Rust Book, ch. 4–10" calls the client's `openExternal` port with `https://doc.rust-lang.org/book/`, and doesn't navigate the window.
- [ ] A broken file shows as Markdown. Example: a mission whose `getMission` gives `{ kind: "raw", markdown: "# Draft\nSome text" }` shows the heading "Draft" and "Some text", and the same footer.
- [ ] The Overview lists the resources. Example: with valid resources, the Overview's Resources tile lists "The Rust Book, ch. 4–10" and "Rust Embedded on Matrix" and has a "See all" link to `/dojos/$dojoId/resources`.

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on the copy, routes and Markdown.
- Footer copy follows "Your tutor keeps your <what> up to date. To change something, select it and ask in the chat.", from `docs/prototypes/dojo-views.html:252`.
- External links go through a client port, `ExternalLinkRepository` with `open(url)`, backed by a new channel `app.openExternal`. Main opens only `http:` and `https:` URLs.

## Interfaces

- Consumes `resourcesContract`, `ResourcesRepository` and `MissionRepository`, from `task-1`.
- Consumes `useMission`, `Overview`, `DojoSidebar` and `Markdown`, from `task-2`.
- Produces `Api.ResourcesDto` and `useResources(dojoId)` on the key `["resources", dojoId]`.
- Produces `ReadOnlyNote` in `apps/client/src/ui/components/dojo/ReadOnlyNote.tsx`, with `what: string`, for `task-4`.
- Produces the client port `ExternalLinkRepository` and the channel `app.openExternal`, for `task-4` and plan 06.

## Reading context

- `docs/prototypes/dojo-views.html:252-290` shows the read-only note, the Mission page and the Resources page.
- `docs/SPEC.md:271-279` shows the views' rules.

## Files affected

- `apps/server/src/application/use-cases/files/get-resources.use-case.ts`
- `apps/server/src/infrastructure/controllers/files/get-resources.controller.ts`, `get-resources.controller.test.ts`
- `apps/server/src/infrastructure/controllers/app/open-external.controller.ts`, `open-external.controller.test.ts`
- `apps/server/src/infrastructure/routes/files.routes.ts`, `app.routes.ts`, and their tests
- `packages/api-schema/src/dtos/files/resources.dto.ts`, `packages/api-schema/src/dtos/app/open-external-request.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/resources.entity.ts`, `apps/client/src/domain/repositories/files.repository.ts`, `external-link.repository.ts`
- `apps/client/src/infrastructure/repositories/files/ipc-files.repository.ts`, `in-memory-files.repository.ts`
- `apps/client/src/infrastructure/repositories/external-link/ipc-external-link.repository.ts`, `in-memory-external-link.repository.ts`
- `apps/client/src/application/queries/files/use-resources.query.ts`
- `apps/client/src/ui/components/dojo/ReadOnlyNote.tsx`, `MissionView.tsx`, `ResourcesView.tsx`, `Overview.tsx`
- `apps/client/src/ui/components/shared/Markdown.tsx`
- `apps/client/src/routes/dojos.$dojoId.mission.tsx`, `dojos.$dojoId.mission.test.tsx`, `dojos.$dojoId.resources.tsx`, `dojos.$dojoId.resources.test.tsx`, `dojos.$dojoId.index.test.tsx`

## Blocked by

task-2
