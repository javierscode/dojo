# Plan for the lesson cycle

## Scope

A published lesson becomes answerable, and the lesson cycle runs end to end.

The learner answers as they go:
- **Quizzes** are corrected the moment the learner picks. A wrong pick turns red and explains nothing, so the next try is pure recall. The correct option and the explanations appear once the learner is right or out of attempts.
- **Freeform answers** save as the learner types. The solution unlocks once they have written something, and revealing it freezes the answer.

The learner finishes the lesson:
- After the last block, a closing section counts the answered blocks and offers "I'm done" (⌘↵), which asks for confirmation.
- Finishing freezes every answer and sends them to the tutor.
- Each block waits for its feedback while the tutor reviews.

The tutor gives feedback:
- It calls `give_feedback`, and each answered block shows its verdict as a footer.
- The closing section shows one chip per verdict.
- "Next lesson" becomes available once the tutor has updated the learning records.

The next lesson starts:
- "Next lesson" opens it at once as "Being agreed", in a new session.

This is the seventh of eleven stacked plans. Its branch starts from plan 06's (`lessons`).

## Out of scope

- Answers from `custom` blocks: plan 11 (`custom-blocks`). The finish payload already has a place for them.
- Opening a finished lesson with its conversation, and folding earlier sessions: plan 08 (`lesson-history`).

## Constraints

- New channels: `lesson.answerQuiz`, `lesson.answerBlock`, `lesson.revealSolution`, `lesson.finish`, `lesson.startNext`. New MCP tool: `give_feedback`, with `allowedTools` gaining `mcp__dojo__give_feedback`.
- The progress file's fields, inside plan 06's `version: 1` shape:
  - `quizHistory[blockId] = { "picks": number[] }`, with options numbered from 0. How the quiz ended is derived from the picks and the quiz as it now stands, never stored, because the tutor may republish it with another key or fewer attempts;
  - `answers[blockId] = { "text": string, "revealed": boolean }` for `freeform`;
  - `feedback = { "items": { [blockId]: { "verdict": "correct" | "partial" | "incorrect", "comment": string } }, "givenAt": ISO string } | null`;
  - `finishedAt: ISO string | null`.
- A quiz is corrected on the server. The lesson DTO keeps leaving out `correct` and the explanations until the quiz is got or out of attempts (`docs/DESIGN.md:86`).
- `LessonProgress` holds the rules: `answer()`, `answerQuiz()`, `revealSolution()`, `finish()` and `withFeedback()`. Each fails with `LessonFinishedException` once the lesson is finished, except `withFeedback()`, which needs it finished.
- The Finish message is exactly this line, a blank line, and a fenced `json` block:

  ```
  The learner finished lesson <n>. Their answers, by block:
  ```

  The JSON is an array with one entry per answer-holding block, in lesson order:
  - `{ "id": "w1", "type": "quiz", "picks": [2, 1], "gotIt": true }`
  - `{ "id": "f1", "type": "freeform", "text": "…", "revealed": false }`
  - `{ "id": "order", "type": "custom", "answer": … }`
  - a block left blank: `{ "id": "…", "type": "…", "unanswered": true }`
- A later session's kickoff is exactly:

  ```
  Today is <YYYY-MM-DD>. The last lesson was on <YYYY-MM-DD>.
  Propose the next lesson from the learning records with propose_lesson.
  ```

  The last lesson's date is its `finishedAt`, in the Mac's local time zone.
- UI strings come from `docs/prototypes/lesson-cycle.html`, `docs/prototypes/quiz-attempts.html` and `docs/prototypes/visual-style.html`.
- Feedback footers are full width, tinted with the tone at 11% (`--success`, `--warning` or `--destructive`), with a circle icon, the bold verdict in the tone's `--*-ink`, and the comment. There is no badge and no side rule. Blank and waiting footers use `--muted-foreground` on `color-mix(in oklch, var(--foreground) 4%, transparent)`.

## Tasks

Numbered so each task follows everything it depends on. A task can start once everything in `Blocked by` is done.

| # | Task | Blocked by | Size | Why here |
| --- | --- | --- | --- | --- |
| 1 | [Answer quizzes](task-1.md) | — | M | |
| 2 | [Answer freeform blocks](task-2.md) | 1 | M | after task 1, since both change `LessonProgress` and the lesson DTO |
| 3 | [Finish a lesson](task-3.md) | 2 | M | the payload needs both answer kinds |
| 4 | [Show the tutor's feedback](task-4.md) | 3 | M | feedback needs a finished lesson |
| 5 | [Start the next lesson](task-5.md) | 4 | M | needs the `ready` phase |
