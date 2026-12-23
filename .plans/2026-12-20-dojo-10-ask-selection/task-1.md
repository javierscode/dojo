# Ask about a selection in a lesson

Selecting text in a lesson shows a floating "Ask about this" button with ⌘L beside it. Either one inserts the selection into the composer as a quote token at the cursor and puts the cursor after it. Each ⌘L adds another token. Hovering a token shows its whole passage with its lesson and block, and Backspace removes it like a character. The passage stays tinted in the lesson until the message is sent. The sent message keeps its tokens, and the tutor receives each passage inline with its lesson and block.

## Acceptance criteria

Tested through `message.vo.test.ts`, the `sendMessage` controller with fakes (the fake provider, `in-memory-transcript`), and page tests of `/dojos/$dojoId/lessons/$number` with the client fakes.

- [ ] A message with passages reaches the session as one text with inline tags. Example: `sendMessageController({ dojoId, segments: [{ _tag: "Text", text: "¿Por qué " }, { _tag: "Passage", text: "let b = a; mueve el String", source: { _tag: "LessonBlock", lesson: 4, blockId: "w1", label: "quiz 01" } }, { _tag: "Text", text: " falla?" }] })` makes the fake provider receive `¿Por qué <passage lesson="4" block="w1">let b = a; mueve el String</passage> falla?`.
- [ ] Passage text is escaped. Example: a passage `Vec<&str>` reaches the session as `<passage lesson="4" block="prose">Vec&lt;&amp;str&gt;</passage>`.
- [ ] The transcript keeps the segments. Example: after that send, `getTranscript` gives the learner message with the same three segments.
- [ ] Selecting text shows the button. Example: selecting "mientras exista una referencia compartida" in a prose block shows a button "Ask about this" with "⌘L".
- [ ] The button inserts a token at the cursor. Example: with the composer holding "¿Por qué |?" (cursor at `|`), clicking "Ask about this" gives "¿Por qué [token]|?", with the cursor after the token.
- [ ] Each ⌘L adds a token. Example: selecting one passage and pressing ⌘L, then another and pressing ⌘L, leaves two tokens in the order they were added.
- [ ] The token shows the start of its passage. Example: the passage "Por eso push pide &mut self: mientras exista…" shows as "Por eso push pide &mut self:…" (28 characters and "…").
- [ ] Code keeps its lines. Example: selecting lines of a Python code block sends them with their line breaks and indentation, and a selection from prose over a quiz puts each block on its own line, without the panel's number and head.
- [ ] Long selections are capped. Example: a 2010-character selection gives a passage of its first 2000 characters plus "…".
- [ ] Hovering a token shows the whole passage and its source. Example: a token from quiz `w1`, the lesson's first panel, has the tooltip "Lesson 4, quiz 01: let primero = &v[0];". A token from prose has "Lesson 4, text: …".
- [ ] Backspace removes a token. Example: with the cursor right after a token, Backspace removes the token and nothing else.
- [ ] The passage stays tinted until sent. Example: after inserting a token, the selected text in the lesson is a range of the `passage-pending` CSS highlight, which leaves the lesson's DOM as React rendered it. After sending, the highlight has none.
- [ ] The sent message keeps its tokens. Example: after sending, the learner bubble shows "¿Por qué", the token, and "falla?", and the token's tooltip is the same as in the composer.

## Verification

- `npm test` covers every criterion
- In `npm run dev`, select two passages in a lesson with ⌘L, write around them, send, and read the tutor's answer quoting them

## Constraints

- The plan's Constraints on segments, sources, caps and the inline tags.
- Only selections inside the lesson's article give a passage. A selection spanning two blocks takes the source of the block where it starts.
- ⌘L reads the selection before it moves the focus to the composer.

## Interfaces

- Consumes `Composer`, `ChatThread` and `useSendMessage()`, from plan 03's `task-4`, and the lesson's block components, from plan 06's `task-3`.
- Produces `TextSegment`, `PassageSegment` and `PassageSource` in `apps/client/src/domain/value-objects/message.vo.ts`, and their server twins, for `task-2` and plan 11.
- Produces `toTutorText(segments): string` in `apps/server/src/domain/services/tutor-text.service.ts`.
- Produces `useAskAboutSelection()`, which inserts a `PassageSegment` into the composer, for `task-2` and plan 11.
- Changes `Api.SendMessageRequestDto` from `{ dojoId, text }` to `{ dojoId, segments }`.

## Reading context

- `docs/SPEC.md:84` defines a question and its passages.
- `docs/SPEC.md:296-300` shows the selection, the tokens and the tint.
- `docs/DESIGN.md:211` shows the composer's schema and the message's segments.
- `docs/prototypes/ask-selection.html:131-132` shows the decision record.
- `docs/prototypes/ask-selection.html:162-166` shows the token and its tooltip.
- `docs/prototypes/ask-selection.html:257-300` shows the selection, the cap, the button and ⌘L.

## Files affected

- `apps/server/src/domain/value-objects/message.vo.ts`, `message.vo.test.ts`
- `apps/server/src/domain/services/tutor-text.service.ts`, `tutor-text.service.test.ts`
- `apps/server/src/domain/entities/transcript-entry.entity.ts`
- `apps/server/src/application/use-cases/session/send-message.use-case.ts`
- `apps/server/src/infrastructure/controllers/session/send-message.controller.ts`, `send-message.controller.test.ts`
- `packages/api-schema/src/dtos/session/send-message-request.dto.ts`, `transcript.dto.ts`, `packages/api-schema/src/dtos/shared/message-segment.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/value-objects/message.vo.ts`, `message.vo.test.ts`
- `apps/client/src/domain/states/pending-passages.state.ts`
- `apps/client/src/application/hooks/chat/use-ask-about-selection.hook.ts`
- `apps/client/src/ui/components/chat/Composer.tsx`, `PassageNode.tsx`, `PassageToken.tsx`, `ChatThread.tsx`
- `apps/client/src/ui/components/lesson/AskAboutThis.tsx`, `LessonPage.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

none
