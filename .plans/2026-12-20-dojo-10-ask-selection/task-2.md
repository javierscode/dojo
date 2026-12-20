# Ask from Dojo views and finished lessons

"Ask about this" works beyond the live lesson. In the Mission view and the reference reader, a passage is labelled with the view. In a finished lesson, asking switches the chat column to the live session with the token in the composer, and the finished lesson stays in the centre. ⌘L with nothing selected focuses the composer, reopening the chat if it is hidden. An empty chat hints at it: "Select text in the lesson, then press ⌘L".

## Acceptance criteria

Tested through the `sendMessage` controller with fakes, and page tests of `/dojos/$dojoId/mission`, `/dojos/$dojoId/references/$slug` and `/dojos/$dojoId/lessons/$number` with the client fakes.

- [ ] A passage from the Mission is labelled and tagged. Example: selecting text in the Mission view and pressing ⌘L adds a token whose tooltip starts with "Mission: ". Sending it makes the fake provider receive `<passage source="mission">…</passage>`.
- [ ] A passage from a reference is labelled and tagged. Example: in the reference "Ownership cheat sheet" (`ownership`), the tooltip starts with "Reference: Ownership cheat sheet: ", and the session receives `<passage source="reference:ownership">…</passage>`.
- [ ] Asking from a finished lesson switches the chat to the live session. Example: on finished lesson 1, with the chat showing "Lesson 1 conversation" read-only, clicking "Ask about this" shows the live chat with the token in its composer. The URL stays `/dojos/$dojoId/lessons/1`, and the centre still shows lesson 1.
- [ ] The finished lesson's passage keeps its lesson. Example: that token's tooltip starts with "Lesson 1, ", and the session receives `<passage lesson="1" block="…">`.
- [ ] ⌘L with nothing selected focuses the composer. Example: with no selection, pressing ⌘L focuses the composer's editor and inserts nothing.
- [ ] ⌘L reopens a hidden chat. Example: with the chat column hidden (⌥⌘B), pressing ⌘L with or without a selection shows the chat and focuses the composer.
- [ ] An empty chat shows the hint. Example: a live session with no message shows "Select text in the lesson, then press ⌘L".

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on sources and tags.
- On a finished lesson's page, the chat column shows the live session from the moment a passage is added until the learner navigates elsewhere. "Back to live chat" from plan 08 does the same without a passage.

## Interfaces

- Consumes `PassageSource`, `useAskAboutSelection()` and `AskAboutThis`, from `task-1`.
- Consumes `useSetLayout()`, from plan 01's `task-3`, the Mission view and the reference reader, from plan 05, and the finished lesson's page and its read-only chat, from plan 08's `task-1`.

## Reading context

- `docs/SPEC.md:279` shows "Ask about this" in the views.
- `docs/SPEC.md:294` shows asking from a finished lesson.
- `docs/SPEC.md:300` and `docs/SPEC.md:328` show ⌘L with nothing selected.
- `docs/prototypes/ask-selection.html:131-132` shows the decision record.

## Files affected

- `apps/client/src/application/hooks/chat/use-ask-about-selection.hook.ts`
- `apps/client/src/domain/states/chat-column.state.ts`
- `apps/client/src/ui/components/dojo/MissionView.tsx`, `ReferenceReader.tsx`
- `apps/client/src/ui/components/chat/ChatColumn.tsx`, `EmptyChatHint.tsx`
- `apps/client/src/routes/dojos.$dojoId.mission.test.tsx`, `dojos.$dojoId.references.$slug.test.tsx`, `dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-1
