# Answer freeform blocks

A published lesson's `freeform` blocks become answerable, each in its mode:
- `recall` is a short field;
- `write` is a Markdown text area;
- `code` is an editor highlighted by its `language`, with Tab indenting, never run.

The answer saves as the learner types, so they can leave and come back. "Show solution" stays locked with "Write something first" until the learner has written something. Revealing the solution shows it and freezes the answer.

## Acceptance criteria

Tested through the `answerBlock` and `revealSolution` controllers with fakes, `lesson-progress.entity.test.ts`, and page tests of `/dojos/$dojoId/lessons/$number` with fake timers.

- [ ] An answer saves. Example: `answerBlockController({ dojoId, number: 1, blockId: "f1", text: "fn len(s: &str) -> usize { s.len() }" })` gives `{ status: 200, body: {} }`, and the progress holds `answers.f1 = { text: "fn len…", revealed: false }`.
- [ ] Typing saves once the learner pauses. Example: typing "abc" into `f1`'s editor sends no request until 500 ms pass without a key. Then it sends one `lesson.answerBlock` with `text: "abc"`, and the head shows "Saved".
- [ ] A save that fails is kept and tried again. Example: with `f1` saved as "fn len" and the lesson file unreadable, typing more shows no "Saved" while the text differs from the stored answer; once the save fails the head shows "Not saved, trying again", and the save goes again every 3 s until it lands, when the head shows "Saved".
- [ ] The solution needs an answer first. Example: with `f1` empty, "Show solution" is disabled with the hint "Write something first", and `revealSolutionController({ dojoId, number: 1, blockId: "f1" })` gives `{ status: 409, body: { _tag: "NothingWrittenYet" } }`.
- [ ] Revealing shows the solution and freezes the answer. Example:
  - With `f1` answered, `revealSolution` gives `{ status: 200, body: { solution: "```rust\nfn len(s: &str) -> usize { s.len() }\n```" } }`, and the progress holds `revealed: true`.
  - A later `answerBlock` on `f1` gives `{ status: 409, body: { _tag: "AnswerFrozen" } }`.
  - The page shows the solution, a read-only editor and the hint "Answer frozen".
- [ ] Before revealing, the page warns. Example: once `f1` holds text, the hint reads "Revealing the solution freezes your answer", and "Show solution" is enabled.
- [ ] Each mode gets its control. Example: a `recall` block renders a `textbox` of one line, `write` a multi-line `textbox`, and `code` a multi-line `textbox` over a highlighted `<pre>`.
- [ ] Tab indents in the code editor. Example: in `f1`'s editor, pressing Tab inserts 4 spaces at the cursor and keeps the focus in the editor.
- [ ] The DTO hides the solution until it is revealed. Example: `getLesson` gives `f1` without `solution` until `revealed: true`, and with it after.
- [ ] Answers on a finished lesson are refused. Example: `answerBlock` on a finished lesson gives `{ status: 409, body: { _tag: "LessonFinished" } }`.

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev`, the code editor's highlighting stays aligned with the caret while typing and scrolling, in light and dark

## Constraints

- The plan's Constraints on the progress file and `LessonProgress`.
- The code editor is our own: a transparent `textarea` over a `<pre>` highlighted by the same Shiki highlighter and Catppuccin themes as `code` blocks (`docs/DESIGN.md:212`). It is a component in `apps/client/src/ui/components/lesson/CodeEditor.tsx`, with no editor library.
- The 500 ms debounce lives in the client, before the mutation runs (`docs/DESIGN.md:213`).
- Block head statuses: "Saved" only while the text on screen is the answer stored, "Not saved, trying again" after a save failed, "Answer frozen" once revealed. An empty block shows no status.

## Interfaces

- Consumes `LessonProgress.answerQuiz` and the progress repository's shape, from `task-1`.
- Consumes `FreeformBlock`, `PracticePanel`, `CodeHighlighter` and `useLesson`, from plan 06's `task-3`.
- Produces `LessonProgress.answer(blockId, value)` and `LessonProgress.revealSolution(blockId)`, for `task-3`.
- Produces `Api.AnswerBlockRequestDto`, `Api.RevealSolutionRequestDto`, `Api.SolutionDto`, and the client mutations `useAnswerBlock()` and `useRevealSolution()`.
- Produces `CodeEditor`, with `CodeEditorProps = { value: string; language: string; readOnly: boolean; onChange(value: string): void }`.

## Reading context

- `docs/SPEC.md:221` shows the freeform rules.
- `docs/prototypes/visual-style.html:440-460` shows the freeform block, its locked "Show solution" and hint.
- `docs/prototypes/visual-style.html:550-605` shows the editor's painting, Tab and the frozen state.

## Files affected

- `apps/server/src/domain/entities/lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/application/exceptions/lesson/nothing-written-yet.exception.ts`, `answer-frozen.exception.ts`
- `apps/server/src/application/use-cases/lesson/answer-block.use-case.ts`, `reveal-solution.use-case.ts`, `get-lesson.use-case.ts`
- `apps/server/src/infrastructure/controllers/lesson/answer-block.controller.ts`, `reveal-solution.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`
- `packages/api-schema/src/dtos/lesson/answer-block-request.dto.ts`, `reveal-solution-request.dto.ts`, `solution.dto.ts`, `lesson.dto.ts`, and the error DTOs, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/mutations/lesson/use-answer-block.mutation.ts`, `use-reveal-solution.mutation.ts`
- `apps/client/src/ui/components/lesson/FreeformBlock.tsx`, `CodeEditor.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-1
