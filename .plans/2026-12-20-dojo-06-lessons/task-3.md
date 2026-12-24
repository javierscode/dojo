# Publish a lesson and render it

When the tutor has written the lesson file, it calls `publish_lesson({ path })`. The app checks the file against every rule and the Dojo's references and resources, and answers with every issue by line so the tutor can fix the file and call again. When it passes, the lesson is published and the proposal ends. The Dojo moves to `studying`, the chat shows "Published lesson 1, <title>", and the lesson opens in the centre, rendered:
- the title and objective;
- `prose` with GFM, KaTeX and Mermaid;
- `code` highlighted by Shiki, with "Copy code";
- `quiz` and `freeform` as numbered practice panels;
- `custom` blocks' heads.

A session publishes one lesson, and may republish it until the learner finishes it, with answers kept by block `id`.

## Acceptance criteria

Tested through `mcp.routes.ts` with a real MCP client and fakes, the `getLesson` and `listLessons` controllers, `phase.service.test.ts`, the `LessonFileRepository` and `LessonProgressRepository` conformance suites, and page tests of `/dojos/$dojoId/lessons/$number`.

- [ ] A valid lesson publishes. Example: with the spec's example lesson (adapted to have no earlier lessons) at `lessons/0001-ownership.md`, `tools/call publish_lesson { path: "lessons/0001-ownership.md" }`:
  - answers `"Published lesson 1."`;
  - leaves `.dojo/lessons/0001-ownership.json` with `{ version: 1, sessionId, published: true, finished: false, answers: {}, uiState: {}, quizHistory: {}, feedback: null }`;
  - leaves `dojo.json`'s `proposal: null`;
  - makes the client-event store gain `LessonPublished`.
- [ ] An invalid lesson lists every issue. Example: the same file with two correct options and no `primarySource` answers `isError: true` with the text `"The lesson has 2 issues. Fix them and call publish_lesson again.\nline 1: The frontmatter needs primarySource, with title and url.\nline 8: …"`, and no progress file is written.
- [ ] Only the session's own lesson, under `lessons/`. Example:
  - `{ path: "../MISSION.md" }` answers `isError: true` with "publish_lesson takes a file under lessons/.";
  - after lesson 1 published in this session, publishing `lessons/0002-x.md` answers `isError: true` with "This session already published lesson 1.".
- [ ] The primary source matches the resources. Example: a lesson whose `primarySource.url` isn't the URL of the resource marked `(primary)` in `RESOURCES.md` answers an issue on line 1: "primarySource must be the resource marked (primary) in RESOURCES.md: <url>.".
- [ ] Republishing keeps answers by `id`. Example: with progress `answers: { w1: …, f1: … }` seeded, republishing a version without `f1` leaves `answers: { w1: … }`. After `finished: true`, republishing answers `isError: true` with "Lesson 1 is finished, so it can't change.".
- [ ] The phase follows the spec's table. Example: `phase({ liveSessionLesson: None })` gives `"planning"`, and a published unfinished lesson gives `"studying"`. A finished lesson without feedback gives `"reviewing"`, and one with feedback gives `"ready"`.
- [ ] The lesson DTO hides the answers. Example: `getLessonController({ dojoId, number: 1 })` gives the blocks with each quiz option as `{ text }` only, with no `correct` and no `explanation`.
- [ ] The page renders each block. Example: `/dojos/$dojoId/lessons/1` shows:
  - the heading "Ownership and borrowing" and the objective;
  - prose with `$x^2$` rendered as an element with the class `katex`;
  - a `mermaid` fence handed to the Mermaid component with its source;
  - the `rust` code with a "Copy code" button;
  - the quiz as a panel numbered "01" with its question and three options, disabled;
  - the freeform as "02";
  - the custom block's head "Interactive".
- [ ] The Dojo shows it is studying. Example: after `LessonPublished`, the switcher card reads "Studying, your turn", the sidebar lists "1 Ownership and borrowing", and the chat shows "Published lesson 1, Ownership and borrowing".

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev`, a published lesson's Mermaid diagram renders, code is highlighted in Catppuccin Latte and Mocha, and KaTeX display math renders

## Constraints

- The plan's Constraints on tool results, the progress file, the phase, Shiki and the DTO.
- `LessonFile` loads even when the file is an invalid draft (`docs/DESIGN.md:63`). `LessonProgress` holds the app's rules, and publishing loads both halves.
- The tool's text lists errors first, then warnings, each as `line <n>: <message>`. Warnings alone don't fail the publish, and they are appended to the success text.
- Markdown in the client: `react-markdown` with `remark-gfm`, `remark-math` and `rehype-katex`. A code component sends `mermaid` to Mermaid and everything else to Shiki (`docs/DESIGN.md:210`). The server sends `prose` blocks as Markdown source.
- Practice panels are tinted with `color-mix(in oklch, var(--primary) 6%, var(--background))` and numbered in the margin as "01", "02" (600 weight, 28px, primary at 70%), from `docs/prototypes/visual-style.html`. Numbering counts `quiz`, `freeform` and `custom` blocks marked `answer`. A `custom` block without `answer` is a figure with the caption "Interactive figure" and no number.
- The activity line "Published lesson N, <title>" comes from `publish_lesson`'s successful result, through the label service.

## Interfaces

- Consumes `parse` and `Block`, from `task-1`.
- Consumes `McpToolRegistry`, `useLessons` and the lesson route, from `task-2`.
- Consumes `ResourcesRepository` and `ReferenceRepository`, from plan 05, and `Markdown`, which this task extends with KaTeX and Mermaid.
- Produces `LessonFileRepository` (`get(number): Effect<Option<LessonFile>>`, `list`) and `LessonProgressRepository` (`get(number)`, `save(progress)`), with their adapters, for `task-4` and plan 07.
- Produces the `LessonProgress` entity, for plan 07, which adds `answer()`, `answerQuiz()`, `finish()` and `withFeedback()`.
- Produces `phase(input): Phase` in `apps/server/src/domain/services/phase.service.ts`, for plan 07 and plan 09.
- Produces `Api.LessonDto` and `useLesson(dojoId, number)` on the key `["lesson", dojoId, number]`, and the block components in `apps/client/src/ui/components/lesson/` (`ProseBlock`, `CodeBlock`, `QuizBlock`, `FreeformBlock`, `CustomBlockShell`, `PracticePanel`), for `task-4`, plan 07 and plan 11.

## Reading context

- `docs/SPEC.md:72` shows `publish_lesson`.
- `docs/SPEC.md:86-103` shows the phase table.
- `docs/SPEC.md:214-222` shows how each block renders.
- `docs/DESIGN.md:47-65` shows the two lesson aggregates.
- `docs/prototypes/visual-style.html:150-260` shows the practice panels, the numbering and Shiki's themes.
- `docs/prototypes/create-dojo.html:270-280` shows the "Published lesson 1, …" line.

## Files affected

- `apps/server/src/domain/entities/lesson-file.entity.ts`, `lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/domain/repositories/lesson-file.repository.ts`, `lesson-progress.repository.ts`
- `apps/server/src/domain/services/phase.service.ts`, `phase.service.test.ts`
- `apps/server/src/domain/services/tool-activity-label.service.ts`, `tool-activity-label.service.test.ts`
- `apps/server/src/application/use-cases/lesson/publish-lesson.use-case.ts`, `get-lesson.use-case.ts`, `list-lessons.use-case.ts`
- `apps/server/src/application/exceptions/lesson/*.exception.ts`
- `apps/server/src/infrastructure/controllers/lesson/publish-lesson.controller.ts`, `get-lesson.controller.ts`, `list-lessons.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`, `mcp.routes.ts`, `mcp.routes.test.ts`
- `apps/server/src/infrastructure/repositories/lesson/fs-lesson-file.repository.ts`, `fs-lesson-progress.repository.ts`, their `in-memory-` fakes, conformance suites and tests
- `apps/server/src/application/use-cases/dojo/list-dojos.use-case.ts`
- `apps/server/src/infrastructure/app.layer.ts`
- `packages/api-schema/src/dtos/lesson/*.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/lesson.entity.ts`, `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/queries/lesson/use-lesson.query.ts`
- `apps/client/src/ui/components/lesson/*.tsx`, `apps/client/src/ui/components/shared/Markdown.tsx`, `CodeHighlighter.tsx`, `MermaidDiagram.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.tsx`, `dojos.$dojoId.lessons.$number.test.tsx`
- `package.json`, `package-lock.json`

## Blocked by

task-2
