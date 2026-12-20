# Show learning records and references

Learning records open as cards, each with its number, its kind and the lesson it came from. Chips filter the cards by kind, and a superseded record is dimmed, struck through and points to the one that replaced it. References open as a list, and each opens in a reader. A relative link to another reference, from a reference or a view, opens that reference in the reader. The Overview shows the latest three learning records that are still current, and tiles for the references, each with "See all".

## Acceptance criteria

Tested through the `listLearningRecords`, `listReferences` and `getReference` controllers with fakes, and page tests of `/dojos/$dojoId/records`, `/dojos/$dojoId/references`, `/dojos/$dojoId/references/$slug` and `/dojos/$dojoId/` with the client fakes.

- [ ] Records list newest first, with what superseded them. Example: records 5 (`kind: corrected`, `lesson: 1`) and 7 (`kind: corrected`, `lesson: 2`, `supersedes: 5`) give `{ status: 200, body: [{ number: 7, kind: "corrected", lesson: 2, title, body, supersededBy: null }, { number: 5, …, supersededBy: 7 }] }`.
- [ ] A record that breaks its contract is listed raw. Example: a record with `kind: guessed` lists as `{ number, kind: null, raw: "<its text>" }` and shows as a plain card with its Markdown.
- [ ] Chips filter by kind with counts. Example: with 8 records (3 understood, 2 corrected, 2 prior, 1 mission), the page shows "All 8", "Understood 3", "Corrected 2", "Already knew 2" and "Mission changed 1". Clicking "Corrected 2" leaves 2 cards.
- [ ] Cards show their number, kind and lesson. Example: record 7 shows "0007", "Corrected" and "Lesson 2". Record 5 is struck through and shows "Superseded by 0007".
- [ ] References list and open in the reader. Example: with `reference/ownership.md` titled "Ownership cheat sheet", the References page lists "Ownership cheat sheet". Clicking it navigates to `/dojos/$dojoId/references/ownership`, which shows its Markdown and a "‹ References" link back.
- [ ] A relative link opens the reader. Example: a reference whose Markdown has `[see](../reference/borrowing.md)`, clicked, navigates to `/dojos/$dojoId/references/borrowing`. An unknown slug shows "This reference doesn't exist yet." and the "‹ References" link. **This text is new.**
- [ ] The Overview shows the latest current records and the references. Example: with records 1 to 8, where 8 supersedes 6, "Latest learning records" shows 8, 7 and 5, then "See all 8". The References tile lists the titles, with "See all".
- [ ] The sidebar counts records and references. Example: with 8 records and 2 references, the sidebar shows "Learning records 8" and "References 2", both enabled.
- [ ] Each view ends with its footer. Example: the records page ends with "Your tutor keeps your learning records up to date. To change something, select it and ask in the chat.", and the references list and reader with "… your references …".

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on the copy, routes and Markdown.
- Kind labels: `understood` "Understood", `corrected` "Corrected", `prior` "Already knew", `mission` "Mission changed". A record with `kind: mission` shows no lesson.
- A record's number shows zero-padded to 4 digits.
- `supersededBy` is computed when listing: the highest-numbered record that names it in `supersedes`.
- A reference's slug is its file name without `.md`. A slug decodes through a VO that accepts `[a-z0-9-]+` only, so a page param can't escape `reference/`.

## Interfaces

- Consumes `learningRecordContract`, `referenceContract`, `LearningRecordRepository` and `ReferenceRepository`, from `task-1`.
- Consumes `Overview`, `DojoSidebar` and `Markdown`, from `task-2`, and `ReadOnlyNote` and `ExternalLinkRepository`, from `task-3`.
- Produces `Api.LearningRecordDto`, `Api.ReferenceSummaryDto` and `Api.ReferenceDto`, and `useLearningRecords(dojoId)`, `useReferences(dojoId)` and `useReference(dojoId, slug)`, for plan 06 (reference links in lessons) and plan 08 (records a lesson added).
- Produces `ReferenceSlug` in `packages/api-schema/src/value-objects/reference-slug.vo.ts`, for plan 06's link check.

## Reading context

- `docs/prototypes/dojo-views.html:200-250` shows the record data and cards.
- `docs/prototypes/dojo-views.html:295-340` shows the records page, the references list and reader, and the Overview's tiles.
- `docs/SPEC.md:209-212` shows the learning record and reference rules.

## Files affected

- `apps/server/src/application/use-cases/files/list-learning-records.use-case.ts`, `list-references.use-case.ts`, `get-reference.use-case.ts`
- `apps/server/src/infrastructure/controllers/files/list-learning-records.controller.ts`, `list-references.controller.ts`, `get-reference.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/files.routes.ts`, `files.routes.test.ts`
- `packages/api-schema/src/value-objects/reference-slug.vo.ts`, `reference-slug.vo.test.ts`
- `packages/api-schema/src/dtos/files/learning-record.dto.ts`, `reference-summary.dto.ts`, `reference.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/learning-record.entity.ts`, `reference.entity.ts`, `apps/client/src/domain/repositories/files.repository.ts`
- `apps/client/src/infrastructure/repositories/files/ipc-files.repository.ts`, `in-memory-files.repository.ts`
- `apps/client/src/application/queries/files/use-learning-records.query.ts`, `use-references.query.ts`, `use-reference.query.ts`
- `apps/client/src/ui/components/dojo/LearningRecordCard.tsx`, `RecordsView.tsx`, `ReferencesView.tsx`, `ReferenceReader.tsx`, `Overview.tsx`, `DojoSidebar.tsx`
- `apps/client/src/ui/components/shared/Markdown.tsx`
- `apps/client/src/routes/dojos.$dojoId.records.tsx`, `dojos.$dojoId.records.test.tsx`, `dojos.$dojoId.references.index.tsx`, `dojos.$dojoId.references.index.test.tsx`, `dojos.$dojoId.references.$slug.tsx`, `dojos.$dojoId.references.$slug.test.tsx`, `dojos.$dojoId.index.test.tsx`

## Blocked by

task-3
