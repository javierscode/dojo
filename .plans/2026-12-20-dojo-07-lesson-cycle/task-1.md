# Answer quizzes

A published lesson's quizzes become answerable. The learner picks an option by clicking it, or with 1, 2 or 3 when no text field has focus. The server corrects the pick at once and records it.
- **A wrong pick** turns red with a cross, can't be picked again, and explains nothing, so the next try is pure recall. The tries left show as dots in the block's head.
- **The end of the quiz** comes on a right pick or when the tries run out:
  - the correct option turns green;
  - the explanations appear, "Why:" under the correct one and "Why not:" under each wrong pick;
  - the head reads "Got it", "Got it on try 2" or "Missed".

Reloading the lesson shows each quiz as it was left.

## Acceptance criteria

Tested through the `answerQuiz` and `getLesson` controllers with fakes (`in-memory-lesson-file`, `in-memory-lesson-progress`), `lesson-progress.entity.test.ts`, and page tests of `/dojos/$dojoId/lessons/$number`.

- [ ] A wrong pick with tries left reveals nothing. Example: for quiz `w1` with `attempts: 2` and option 0 correct, `answerQuizController({ dojoId, number: 1, blockId: "w1", option: 1 })` gives `{ status: 200, body: { correct: false, attemptsLeft: 1, reveal: null } }`, and the progress holds `quizHistory.w1 = { picks: [1] }`.
- [ ] A right pick reveals the answer. Example: then `option: 0` gives `{ status: 200, body: { correct: true, attemptsLeft: 1, reveal: { correctOption: 0, explanations: [{ option: 0, text: "String is not Copy, so the value moves." }, …] } } }`, and `quizHistory.w1 = { picks: [1, 0] }`.
- [ ] Running out of tries reveals the answer. Example: with `attempts: 1`, `option: 2` gives `correct: false`, `attemptsLeft: 0` and a `reveal`.
- [ ] Bad picks are refused. Example:
  - picking option 1 again after it was wrong gives `{ status: 409, body: { _tag: "OptionAlreadyPicked" } }`;
  - any pick on a quiz got or out of attempts gives `{ status: 409, body: { _tag: "QuizAlreadyDone" } }`;
  - any pick on a finished lesson gives `{ status: 409, body: { _tag: "LessonFinished" } }`;
  - `option: 7` on a 3-option quiz gives `{ status: 400, body: { _tag: "InvalidRequest" } }`.
- [ ] A republished quiz ends by its current key and attempts. Example: after a wrong pick `[1]`, the tutor republishes `w1` with `attempts: 1`, and `getLesson` reveals it while any further pick gives `QuizAlreadyDone`; with option 1 as the new key instead, the Finish message says `gotIt: true`.
- [ ] The lesson DTO reveals only finished quizzes. Example: `getLesson` after the right pick gives `w1` with `correctOption`, the explanations and `picks: [1, 0]`. An untouched quiz in the same lesson has neither `correctOption` nor explanations.
- [ ] The page shows tries and wrong picks. Example: with `attempts: 2`, the head shows "2 tries left". Clicking option 2 (wrong) makes it red with "✕", disabled, and the head shows "1 try left". No explanation appears.
- [ ] The page shows the end of the quiz. Example: then clicking option 1 (right) makes it green, shows "Why:" with its explanation and "Why not:" under option 2, and the head reads "Got it on try 2".
- [ ] Number keys answer the next unanswered quiz. Example: with the focus on the page body, pressing "1" picks option 1 of the first quiz still open. With the focus in a text field or a dialog, such as the one asking to finish, or with ⌘ held, "1" does nothing. A pick can't be undone, so with that quiz off screen "1" scrolls to it, and the next press picks.

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on the progress file, `LessonProgress` and the DTO.
- Head copy, from `docs/prototypes/quiz-attempts.html`: "<n> tries left", "1 try left", "Got it", "Got it on try <n>" and "Missed". Explanations are "Why:" for the correct option and "Why not:" for each wrong pick. A general explanation shows under the options.
- A quiz without `attempts` has 1.
- The keys 1 to 9 map to options 1 to 9, and a key beyond the option count does nothing.

## Interfaces

- Consumes `LessonFileRepository`, `LessonProgressRepository`, `LessonProgress`, `getLesson`, `useLesson`, `QuizBlock` and `PracticePanel`, from plan 06's `task-3`.
- Produces `LessonProgress.answerQuiz(blockId, option, quiz): Effect<{ progress: LessonProgress; result: QuizResult }, OptionAlreadyPickedException | QuizAlreadyDoneException | LessonFinishedException>`, for `task-3`.
- Produces `Api.AnswerQuizRequestDto`, `Api.QuizResultDto` and the client mutation `useAnswerQuiz()`, which writes the result into `["lesson", dojoId, number]`.

## Reading context

- `docs/SPEC.md:220` shows the quiz's behaviour.
- `docs/DESIGN.md:86` shows server-side correction.
- `docs/prototypes/quiz-attempts.html:137-140` shows the decision record.
- `docs/prototypes/quiz-attempts.html:180-240` shows the head, the option states and the explanations.

## Files affected

- `apps/server/src/domain/entities/lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/domain/exceptions/lesson-finished.exception.ts`, `option-already-picked.exception.ts`, `quiz-already-done.exception.ts`
- `apps/server/src/application/use-cases/lesson/answer-quiz.use-case.ts`, `get-lesson.use-case.ts`
- `apps/server/src/infrastructure/controllers/lesson/answer-quiz.controller.ts`, `answer-quiz.controller.test.ts`, `get-lesson.controller.ts`, `get-lesson.controller.test.ts`
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`
- `apps/server/src/infrastructure/repositories/lesson/fs-lesson-progress.repository.ts`, `in-memory-lesson-progress.repository.ts`, `lesson-progress.repository.conformance.ts`
- `packages/api-schema/src/dtos/lesson/answer-quiz-request.dto.ts`, `quiz-result.dto.ts`, `lesson.dto.ts`, and the error DTOs, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/lesson.entity.ts`, `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/mutations/lesson/use-answer-quiz.mutation.ts`
- `apps/client/src/ui/components/lesson/QuizBlock.tsx`, `LessonPage.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

none
