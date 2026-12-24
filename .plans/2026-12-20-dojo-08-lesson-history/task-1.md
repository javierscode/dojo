# Open a finished lesson with its conversation

A finished lesson opens from the lesson list, read-only, with each verdict as its block's footer. Its closing section shows:
- the date it was finished, and that answers are frozen;
- the verdict chips;
- the tutor's summary;
- how many learning records it added, with a link to them.

The chat column switches to that lesson's session, read-only. Its header reads "Lesson 1 conversation" with a "Read-only" label, and the thread has date rows. In place of the composer, a bar says the conversation is closed, shows the live session's turn, and offers "Back to live chat", which reopens the live lesson and its chat.

## Acceptance criteria

Tested through the `getTranscript` and `getLesson` controllers with fakes, and page tests of `/dojos/$dojoId/lessons/$number` with the client fakes.

- [ ] An earlier session's transcript reads back. Example: with lesson 1's session `s1` and the live session `s2`, `getTranscriptController({ dojoId, sessionId: "s1" })` gives `{ status: 200, body: { seq, turn: "learner", items: [...] } }` with `s1`'s items. A `sessionId` of another Dojo gives `{ status: 404, body: { _tag: "SessionNotFound" } }`.
- [ ] The lesson DTO carries what the closing section needs. Example: `getLessonController({ dojoId, number: 1 })` for a finished lesson gives:
  - `finishedAt: "2026-12-20T10:00:00.000Z"` and `sessionId: "s1"`;
  - `summary: "Hoy has entendido los moves…"`, all the tutor says in its first turn after `give_feedback`, one message per paragraph;
  - `addedRecords: [7, 8]`, the records whose `lesson` is 1.
- [ ] The summary stops at the end of that turn. Example: "Resumen.", a saved record, "Todo guardado.", then the learner's "¡Gracias!" and the tutor's "De nada." give `summary: "Resumen.\n\nTodo guardado."`.
- [ ] No summary, no summary block. Example: a session with no tutor message after `give_feedback` gives `summary: null`, and the page has no "Your tutor's summary".
- [ ] The finished lesson reads as finished. Example: `/dojos/$dojoId/lessons/1` shows:
  - the "Finished" label;
  - each block's verdict footer, and no enabled answer control;
  - a closing section with "Finished on 20 December", "Answers are frozen. Later warm-ups bring back what you missed.", the verdict chips, "Your tutor's summary" with the summary, and "Added 2 learning records" with a "See them" link to `/dojos/$dojoId/records?lesson=1`.
- [ ] The records view filters by lesson. Example: `/dojos/$dojoId/records?lesson=1` shows only records 7 and 8, with a "Lesson 1" chip that clears the filter.
- [ ] The chat follows the centre. Example: on lesson 1's page, while lesson 2 is live and it is the learner's turn, the chat column shows:
  - the header "Lesson 1 conversation" with "Read-only";
  - `s1`'s messages, with a date row "20 December" before the first message of that day;
  - no composer, and a bar with "This conversation is closed. Lesson 2's chat is live, your turn." and "Back to live chat".
- [ ] Back to live chat. Example: pressing "Back to live chat" navigates to `/dojos/$dojoId/lessons/2`, and the chat column shows the live session with its composer.
- [ ] The live turn shows in the bar. Example: with the live tutor working, the bar reads "This conversation is closed. Lesson 2's chat is live, tutor is working.".

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on `getTranscript`, the summary, the records and the dates.
- Copy, from `docs/prototypes/past-lessons.html`: "Finished on <date>", "Answers are frozen. Later warm-ups bring back what you missed.", "Your tutor's summary", "Added <n> learning records" ("Added 1 learning record"), "See them", "Lesson <n> conversation", "Read-only", "This conversation is closed. Lesson <n>'s chat is live, your turn." (or "tutor is working."), and "Back to live chat".
- With no live lesson yet published ("Being agreed"), the bar names the live lesson's number all the same.
- The read-only chat reuses `ChatThread`. The bar replaces `Composer`, and the model chip is hidden with it.

## Interfaces

- Consumes `VerdictChips`, `ClosingSection`, `BlockFooter` and `FeedbackGiven`, from plan 07.
- Consumes `useTranscript`, `ChatThread` and `Composer`, from plans 03 and 04.
- Consumes `useLearningRecords` and the records route, from plan 05's `task-4`.
- Produces `useTranscript(dojoId, sessionId?)` on the key `["transcript", dojoId, sessionId ?? "live"]`, and `ClosedConversationBar` in `apps/client/src/ui/components/chat/ClosedConversationBar.tsx`, for `task-2` and plan 10.

## Reading context

- `docs/SPEC.md:289-294` shows the past lessons' rules.
- `docs/SPEC.md:307` shows the chat column following the centre.
- `docs/prototypes/past-lessons.html:163-166` shows the decision record.
- `docs/prototypes/past-lessons.html:320-410` shows the closing section, the read-only chat and its bar.

## Files affected

- `apps/server/src/application/use-cases/session/get-transcript.use-case.ts`
- `apps/server/src/application/exceptions/session/session-not-found.exception.ts`
- `apps/server/src/application/use-cases/lesson/get-lesson.use-case.ts`
- `apps/server/src/infrastructure/controllers/session/get-transcript.controller.ts`, `get-transcript.controller.test.ts`
- `apps/server/src/infrastructure/controllers/lesson/get-lesson.controller.ts`, `get-lesson.controller.test.ts`
- `packages/api-schema/src/dtos/session/get-transcript-request.dto.ts`, `packages/api-schema/src/dtos/lesson/lesson.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/lesson.entity.ts`, `apps/client/src/domain/repositories/session.repository.ts`
- `apps/client/src/infrastructure/repositories/session/ipc-session.repository.ts`, `in-memory-session.repository.ts`
- `apps/client/src/application/queries/session/use-transcript.query.ts`
- `apps/client/src/ui/components/lesson/ClosingSection.tsx`, `apps/client/src/ui/components/chat/ClosedConversationBar.tsx`, `ChatColumn.tsx`, `ChatThread.tsx`
- `apps/client/src/ui/components/dojo/RecordsView.tsx`
- `apps/client/src/routes/dojos.$dojoId.tsx`, `dojos.$dojoId.lessons.$number.tsx`, `dojos.$dojoId.lessons.$number.test.tsx`, `dojos.$dojoId.records.tsx`, `dojos.$dojoId.records.test.tsx`

## Blocked by

none
