# Finish a lesson

The lesson ends with a closing section after its last block. It says how many blocks are answered and offers "I'm done" (⌘↵). Finishing is allowed with blocks left blank. A confirmation says how many are blank, and confirming does three things:
- freezes every answer;
- sends them to the tutor, by block `id`, marking blank blocks as unanswered;
- moves the Dojo to `reviewing`.

While the tutor reviews, each answer-holding block shows "Waiting for your tutor's feedback" as its footer, and the closing section shows the review in progress.

## Acceptance criteria

Tested through the `finishLesson` controller with fakes (`in-memory-provider`, `in-memory-lesson-progress`, `TestClock`), page tests of `/dojos/$dojoId/lessons/$number`, and a smoke test with `DOJO_FAKE_PROVIDER=1`.

- [ ] Finishing freezes the lesson and sends the answers. Example: with lesson 1 holding `w1` (picks `[2, 1]`, got it), `f1` (text "fn len…", not revealed) and a blank quiz `q2`, `finishLessonController({ dojoId, number: 1 })` at 2026-12-20T10:00 gives `{ status: 200, body: {} }`. Then:
  - the progress holds `finished: true` and `finishedAt: "2026-12-20T10:00:00.000Z"`;
  - the session's `received` ends with the Finish message, whose JSON is `[{ "id": "w1", "type": "quiz", "picks": [2, 1], "gotIt": true }, { "id": "q2", "type": "quiz", "unanswered": true }, { "id": "f1", "type": "freeform", "text": "fn len…", "revealed": false }]`, in lesson order;
  - `listDojos` gives that Dojo `phase: "reviewing"`.
- [ ] Finishing twice is refused. Example: a second call gives `{ status: 409, body: { _tag: "LessonFinished" } }`, and the session receives nothing more.
- [ ] Finishing during the tutor's turn queues the message. Example: with the tutor working, finishing gives 200 and the Finish message is queued, as plan 04 queues any message.
- [ ] The closing section counts the answers. Example: the page of lesson 1 with 2 of 3 answer-holding blocks answered ends with "End of lesson 1", "2 of 3 answered. Finishing freezes your answers and sends them to your tutor." and "I'm done", whose tooltip is "Finish the lesson (⌘↵)".
- [ ] Finishing asks first. Example: pressing ⌘↵ opens the alert dialog "Finish lesson 1?" with "Your answers freeze and your tutor reviews them. 1 block is blank; it goes as unanswered.", and the buttons "Keep studying" and "I'm done". With 2 blank, the text reads "2 blocks are blank; they go as unanswered.". With none, the sentence about blanks is left out. Esc closes it without finishing.
- [ ] A finish that fails says so. Example: with the lesson file unreadable, confirming "I'm done" leaves the lesson in progress, and the closing section adds "The lesson couldn't be finished. Try again."
- [ ] Reviewing shows on every block. Example: after confirming:
  - each answer-holding block's footer shows "Waiting for your tutor's feedback";
  - the closing section shows "Your tutor is reviewing your answers" and "Feedback appears under each block.";
  - the lesson's label shows "Finished";
  - every answer control is disabled.
- [ ] Smoke: answering and finishing. Example: in the built app with `DOJO_FAKE_PROVIDER=1`, on the smoke lesson, picking the right quiz option, typing in the freeform, and pressing ⌘↵ and "I'm done" shows "Your tutor is reviewing your answers".

## Verification

- `npm test` covers every criterion but the smoke one
- `npm run smoke` covers the smoke criterion

## Constraints

- The plan's Constraints on the Finish message and `LessonProgress`.
- An answer-holding block is a `quiz`, a `freeform`, or a `custom` marked `answer`. A quiz counts as answered once it has a pick, a freeform once its text isn't blank, and a `custom` once it has an `answer`. Plan 11 fills that last case.
- The Finish message's `custom` entries are built from `answers[blockId]` when plan 11 stores them. Until then a `custom` block marked `answer` goes as `unanswered`.
- ⌘↵ works only on a lesson in progress, not on a draft or a finished one.

## Interfaces

- Consumes `LessonProgress.answerQuiz` and `quizHistory`, from `task-1`.
- Consumes `LessonProgress.answer`, `revealSolution` and `answers`, from `task-2`.
- Consumes `SessionSupervisor.send` and the queue, from plans 03 and 04, and `phase`, from plan 06.
- Produces `LessonProgress.finish(now): Effect<LessonProgress, LessonFinishedException>` and `finishPayload(lesson: LessonFile, progress: LessonProgress): ReadonlyArray<FinishEntry>` in `apps/server/src/domain/services/finish-payload.service.ts`, for plan 11.
- Produces `ClosingSection` in `apps/client/src/ui/components/lesson/ClosingSection.tsx` and `BlockFooter` in `apps/client/src/ui/components/lesson/BlockFooter.tsx`, for `task-4` and plan 08.

## Reading context

- `docs/SPEC.md:79-83` shows the Finish message's content.
- `docs/SPEC.md:240-244` shows the finished lifecycle.
- `docs/SPEC.md:281-283` shows the closing section and the review.
- `docs/prototypes/lesson-cycle.html:168-170` shows the decision record.
- `docs/prototypes/lesson-cycle.html:325-400` shows the footers and the closing section.
- `docs/prototypes/lesson-cycle.html:470-485` shows the confirmation dialog.

## Files affected

- `apps/server/src/domain/entities/lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/domain/services/finish-payload.service.ts`, `finish-payload.service.test.ts`
- `apps/server/src/application/use-cases/lesson/finish-lesson.use-case.ts`
- `apps/server/src/infrastructure/controllers/lesson/finish-lesson.controller.ts`, `finish-lesson.controller.test.ts`
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`
- `packages/api-schema/src/dtos/lesson/finish-lesson-request.dto.ts`, `lesson.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/mutations/lesson/use-finish-lesson.mutation.ts`
- `apps/client/src/ui/components/lesson/ClosingSection.tsx`, `BlockFooter.tsx`, `FinishDialog.tsx`, `LessonPage.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`
- `apps/server/src/infrastructure/repositories/provider/fake-scripts/smoke.ts`
- `smoke/lesson-cycle.smoke.ts`

## Blocked by

task-2
