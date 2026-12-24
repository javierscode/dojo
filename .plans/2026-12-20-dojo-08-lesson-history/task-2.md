# Fold earlier sessions into the live chat

A new session's chat starts with the previous session folded into one row: "Lesson 1 conversation · 9 messages". The row opens lesson 1 with its session beside it, read-only, the same view a finished lesson opens from the lesson list.

## Acceptance criteria

Tested through the `getTranscript` controller with fakes, and page tests of `/dojos/$dojoId/lessons/$number` with the client fakes.

- [ ] The live transcript names the previous session. Example: with lesson 1's session `s1` (9 learner and tutor messages) and the live `s2`, `getTranscriptController({ dojoId })` gives `previous: { sessionId: "s1", lesson: 1, messages: 9 }`. In the Dojo's first session it gives `previous: null`.
- [ ] The live chat starts with the fold row. Example: on lesson 2's page, the chat's first item is a button "Lesson 1 conversation · 9 messages", with the tooltip "Open lesson 1 and its conversation".
- [ ] The row opens the earlier lesson and its conversation. Example: clicking it navigates to `/dojos/$dojoId/lessons/1`, and the chat column shows "Lesson 1 conversation" read-only.
- [ ] Only the previous session folds. Example: with sessions for lessons 1, 2 and the live 3, lesson 3's chat shows one row, "Lesson 2 conversation · …".
- [ ] The first session has no row. Example: in a Dojo's first session, the chat starts with its first message.

## Verification

- `npm test` covers every criterion

## Constraints

- `messages` counts learner and tutor messages only, not activity, failures or queue events.
- The previous session is the one whose lesson number is one less than the live session's.

## Interfaces

- Consumes `useTranscript(dojoId, sessionId?)`, the read-only chat and the finished lesson's page, from `task-1`.
- Produces `previous: { sessionId, lesson, messages } | null` on `Api.TranscriptDto`.

## Reading context

- `docs/SPEC.md:288` shows the fold row.
- `docs/prototypes/past-lessons.html:380-390` shows the fold row and its tooltip.
- `docs/prototypes/lesson-cycle.html:430-440` shows the fold row in the new session's chat.

## Files affected

- `apps/server/src/application/use-cases/session/get-transcript.use-case.ts`
- `apps/server/src/infrastructure/controllers/session/get-transcript.controller.test.ts`
- `packages/api-schema/src/dtos/session/transcript.dto.ts`
- `apps/client/src/domain/entities/transcript.entity.ts`
- `apps/client/src/ui/components/chat/FoldRow.tsx`, `ChatThread.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-1
