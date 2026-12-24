# Show the tutor's feedback

When the tutor has reviewed the answers, it calls `give_feedback` with a verdict and a comment per answered block. The app stores the feedback and moves the Dojo to `ready`.
- **Each answered block** shows its verdict as a full-width tinted footer: "Correct.", "Partial." or "Incorrect.", with the comment.
- **Blank blocks** say "Not answered. Your tutor takes it up in a later lesson.".
- **The closing section** shows one chip per verdict with its count, which scrolls to a block with that verdict, and "Next lesson".

While the tutor still writes the learning records and its summary, "Next lesson" stays disabled, and the closing section says "Your tutor is updating your learning records".

## Acceptance criteria

Tested through `mcp.routes.ts` with a real MCP client and fakes, the `giveFeedback` controller, and page tests of `/dojos/$dojoId/lessons/$number`.

- [ ] Feedback is stored and the Dojo is ready. Example: with lesson 1 finished, `tools/call give_feedback { items: [{ blockId: "w1", verdict: "correct", comment: "Bien." }, { blockId: "f1", verdict: "partial", comment: "Falta el lifetime." }] }`:
  - answers "Feedback saved. Sum it up in the chat, then update the learning records.";
  - leaves the progress with `feedback.items` holding both;
  - gives the Dojo `phase: "ready"`;
  - makes the client-event store gain `FeedbackGiven`.
- [ ] Feedback needs a finished lesson. Example: on lesson 1 unfinished, the call answers `isError: true` with "The learner hasn't finished lesson 1 yet.", and nothing is stored.
- [ ] Only answer-holding blocks of the lesson. Example: `blockId: "intro"`, a prose block, or `"zzz"`, an unknown one, answers `isError: true` naming that id, and nothing is stored.
- [ ] Footers show each verdict. Example: after `FeedbackGiven`:
  - `w1`'s footer shows "Correct." and "Bien.";
  - `f1`'s shows "Partial." and "Falta el lifetime.";
  - the blank `q2` shows "Not answered. Your tutor takes it up in a later lesson.".
- [ ] The closing section sums up and scrolls. Example: it shows "Feedback is in", "Your tutor also summed it up in the chat.", and the chips "1 correct", "1 partial" and "1 blank". Clicking "1 partial" calls `scrollIntoView` on `f1`'s block.
- [ ] "Next lesson" waits for the learner's turn. Example: with feedback given and the tutor still working, "Next lesson" is disabled and the closing section shows "Your tutor is updating your learning records". After `TurnChanged({ turn: "learner" })` it is enabled.
- [ ] Calling again replaces the feedback. Example: a second `give_feedback` with `w1: incorrect` leaves only the second call's items.

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on the progress file, the footers and the tool.
- `give_feedback`'s input is `{ items: Array<{ blockId: string; verdict: "correct" | "partial" | "incorrect"; comment: string }> }`, with a JSON Schema built from its DTO.
- It applies to the live session's lesson, the one it published.
- Chip labels: "<n> correct", "<n> partial", "<n> incorrect", "<n> blank". A chip with a count of 0 is left out.
- An answered block with no feedback item shows no footer.

## Interfaces

- Consumes `McpToolRegistry`, from plan 06's `task-2`.
- Consumes `LessonProgress.finish`, `ClosingSection` and `BlockFooter`, from `task-3`.
- Produces `LessonProgress.withFeedback(feedback): Effect<LessonProgress, LessonNotFinishedException>`, and `Api.FeedbackGivenDto`, for `task-5` and plan 08.
- Produces `VerdictChips` in `apps/client/src/ui/components/lesson/VerdictChips.tsx`, for plan 08.

## Reading context

- `docs/SPEC.md:74` shows `give_feedback`.
- `docs/SPEC.md:284-285` shows the feedback and the "Next lesson" wait.
- `docs/prototypes/lesson-cycle.html:325-345` shows the footers.
- `docs/prototypes/lesson-cycle.html:390-440` shows the closing section's chips and "Next lesson".

## Files affected

- `apps/server/src/domain/entities/lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/domain/exceptions/lesson-not-finished.exception.ts`
- `apps/server/src/application/use-cases/lesson/give-feedback.use-case.ts`
- `apps/server/src/infrastructure/controllers/lesson/give-feedback.controller.ts`, `give-feedback.controller.test.ts`
- `apps/server/src/infrastructure/routes/mcp.routes.ts`, `mcp.routes.test.ts`
- `apps/server/src/domain/services/phase.service.ts`, `phase.service.test.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`
- `packages/api-schema/src/dtos/lesson/give-feedback-request.dto.ts`, `feedback-given.dto.ts`, `lesson.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/lesson/BlockFooter.tsx`, `ClosingSection.tsx`, `VerdictChips.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-3
