# Start the next lesson

"Next lesson" opens the next lesson at once, as "Being agreed", with a placeholder for its blocks, and starts a new session for it:
- the previous session's scope closes;
- the new session inherits the Dojo's model and effort;
- the new session receives the kickoff with today's date and the last lesson's date, and proposes the next lesson from the learning records.

The lesson list shows the new lesson with a turn marker until the tutor proposes it.

## Acceptance criteria

Tested through the `startNextLesson` controller with fakes (`in-memory-provider`, `in-memory-dojo`, `in-memory-lesson-progress`, `TestClock`), page tests of `/dojos/$dojoId/lessons/$number`, and a smoke test with `DOJO_FAKE_PROVIDER=1`.

- [ ] Next lesson starts a new session with the later kickoff. Example: with lesson 1 finished on 2026-12-20, feedback given, the learner's turn, and `TestClock` at 2026-12-21:
  - `startNextLessonController({ dojoId })` gives `{ status: 200, body: { number: 2 } }`;
  - the first session's fake store holds `closed: true`;
  - a second session opens with the Dojo's `model` and `effort`, and `received` `[{ text: "Today is 2026-12-21. The last lesson was on 2026-12-20.\nPropose the next lesson from the learning records with propose_lesson." }]`;
  - `dojo.json`'s `liveSession.id` is the new session's.
- [ ] It waits for the tutor. Example: during the tutor's turn, it gives `{ status: 409, body: { _tag: "TutorStillWorking" } }`, and no session opens.
- [ ] It needs a reviewed lesson. Example: with lesson 1 `studying` or `reviewing`, it gives `{ status: 409, body: { _tag: "LessonNotReviewed" } }`.
- [ ] The page opens the next lesson as "Being agreed". Example: pressing "Next lesson" navigates to `/dojos/$dojoId/lessons/2`, which shows "Being agreed", "Your tutor proposes it from your learning records. Agree or change it in the chat." and a blocks placeholder "Written once you agree.". The sidebar's lesson list shows "Being agreed" with a turn dot.
- [ ] The phase restarts. Example: after starting, `listDojos` gives the Dojo `phase: "planning"`.
- [ ] Smoke: one full cycle. Example: in the built app with `DOJO_FAKE_PROVIDER=1`, after finishing the smoke lesson, the fake gives feedback, the footers show their verdicts, and "Next lesson" opens lesson 2 as "Being agreed".

## Verification

- `npm test` covers every criterion but the smoke one
- `npm run smoke` covers the smoke criterion

## Constraints

- The plan's Constraints on the later kickoff.
- `startNextLesson` fails with `TutorStillWorkingException` during the tutor's turn (`docs/DESIGN.md:108`).
- The new session's lesson number is one more than the highest lesson on disk.
- The previous session's transcript stays as it is. Plan 08 shows it.

## Interfaces

- Consumes `LessonProgress.withFeedback`, `FeedbackGiven` and the closing section's "Next lesson", from `task-4`.
- Consumes `SessionSupervisor.start` and `reopen`, from plans 03 and 04, and the "Being agreed" page, from plan 06's `task-2`.
- Produces `SessionSupervisor.startNext(dojo): Effect<void, InfrastructureException>`, and `Api.StartNextLessonRequestDto` and `Api.NextLessonDto`, for plan 08.

## Reading context

- `docs/SPEC.md:285-286` shows "Next lesson".
- `docs/SPEC.md:346-353` shows the cycle.
- `docs/SPEC.md:78` shows the later kickoff's content.
- `docs/prototypes/lesson-cycle.html:400-410` shows the "Being agreed" page after "Next lesson".

## Files affected

- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/lesson/start-next-lesson.use-case.ts`
- `apps/server/src/application/exceptions/lesson/lesson-not-reviewed.exception.ts`
- `apps/server/src/infrastructure/controllers/lesson/start-next-lesson.controller.ts`, `start-next-lesson.controller.test.ts`
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`
- `packages/api-schema/src/dtos/lesson/start-next-lesson-request.dto.ts`, `next-lesson.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/mutations/lesson/use-start-next-lesson.mutation.ts`
- `apps/client/src/ui/components/lesson/ClosingSection.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`
- `apps/server/src/infrastructure/repositories/provider/fake-scripts/smoke.ts`
- `smoke/lesson-cycle.smoke.ts`

## Blocked by

task-4
