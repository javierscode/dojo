# Stream the tutor's replies into the chat

The tutor's reply streams into the Dojo's conversation as it is written. The learner answers from the composer, ↵ sends and ⇧↵ starts a new line, and the turn shows as "Your turn" or "Tutor is working", on the switcher card as well. The session supervisor consumes the session's events:
- it appends each one to the session's transcript with the Dojo's next `seq`;
- it updates the turn;
- it records the native session id in `dojo.json`;
- it pushes each event to the client.

The client's subscription applies those events to the TanStack Query cache, dropping any its snapshot already holds, so components only read queries. The conversation reads back the same after a restart.

## Acceptance criteria

Tested through the `sendMessage` and `getTranscript` controllers (the supervisor behind them) with fakes (`in-memory-provider`, `in-memory-transcript`, `in-memory-client-event`, `in-memory-dojo`, `TestClock`), the `TranscriptRepository` conformance suite, and page tests of `/dojos/$dojoId/` with the client fakes and scripted server events.

- [ ] The tutor's reply is stored and pushed in order. Example: a Dojo whose session the fake scripts as `[SessionStarted("n1"), TextDelta("Hola"), TextDelta(", ¿para qué?"), TurnEnded("completed")]` ends with:
  - the client-event store holding four `dojo` events with `seq` 1 to 4 and that `dojoId`;
  - the transcript store holding four lines with `seq` 1 to 4;
  - `dojo.json`'s `liveSession.nativeId` set to `"n1"`.
- [ ] The transcript reads as a conversation. Example: then `getTranscriptController({ dojoId })` gives `{ status: 200, body: { seq: 4, turn: "learner", items: [{ kind: "message", role: "tutor", text: "Hola, ¿para qué?" }] } }`.
- [ ] Sending reaches the tutor and the transcript. Example: `sendMessageController({ dojoId, text: "Para un ESP32" })` on the learner's turn gives `{ status: 200, body: { seq: 6 } }`. The provider store's `received` ends with `{ text: "Para un ESP32" }`, and the transcript gains a learner message with `seq` 5 and a turn change to `tutor` with `seq` 6.
- [ ] Sending during the tutor's turn is refused for now. Example: while the fake's turn is open, it gives `{ status: 409, body: { _tag: "TutorStillWorking" } }`. Plan 04 replaces this with the queue.
- [ ] An unknown Dojo is a 404. Example: `sendMessageController({ dojoId: "<unknown uuid>", text: "x" })` gives `{ status: 404, body: { _tag: "DojoNotFound" } }`.
- [ ] The client drops events its snapshot already holds. Example: with the transcript query at `seq` 4, a pushed `TutorTextDelta` with `seq` 3 changes nothing, and one with `seq` 5 and text " ¿Más?" makes the last tutor message read "Hola, ¿para qué? ¿Más?".
- [ ] The page shows the stream and the turn. Example: after `TurnEnded`, the page shows "Your turn" and the switcher card "Planning, your turn". After the learner sends, they show "Tutor is working" with a spinner, and the send button is disabled.
- [ ] The composer sends with ↵ and breaks lines with ⇧↵. Example: typing "a", ⇧↵, "b" and ↵ sends `{ text: "a\nb" }` and empties the composer.
- [ ] The transcript survives a restart. Example: the file-system adapter, written by one runtime, read by a new runtime on the same folder, returns the same `items` and `seq`.

## Verification

- `npm test` covers every criterion
- Reviewer judgement: in `npm run dev` with a real connection, the tutor's first question streams into the interview, and quitting and relaunching shows the same conversation

## Constraints

- The plan's Constraints on `seq`, the transcript file and the supervisor.
- `TranscriptEvent` in this task: `SessionStarted { nativeId }`, `LearnerMessage { text }`, `TutorTextDelta { text }`, `TurnChanged { turn: "tutor" | "learner" }`. Plan 04 adds failures and queued messages, and task 5 adds tool activity.
- The `dojo` topic's event DTOs are `Schema.TaggedStruct`s in `packages/api-schema/src/dtos/session/`, each with `dojoId` and `seq`. The client decodes every pushed event and ignores one that fails to decode.
- The subscription is `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`. It mounts in the Dojo's layout route and subscribes before the transcript query fetches. It applies events with `setQueryData` on the key `["transcript", dojoId]`, and batches `TutorTextDelta`s per animation frame.
- The composer is Tiptap 3 with document, paragraph, text and history only. The message's domain type is `ReadonlyArray<TextSegment>`, so plan 10's `PassageSegment` joins it without touching the editor's callers.
- The interview's composer placeholder is "Answer your tutor…".

## Interfaces

- Consumes `SessionSupervisor.start`, the `Dojo` entity, `DojoRepository` and the Dojo's layout route, from `task-3`.
- Consumes `ProviderSession.events` and `send`, and the fake's `script()`, from `task-2`.
- Consumes `ClientEventRepository.publish` and the client's `ServerEventRepository.subscribe`, from plan 02.
- Produces `TranscriptRepository` with `append(sessionId, entry)` and `read(sessionId): Effect<ReadonlyArray<TranscriptEntry>>`, and its `fs-` and `in-memory-` adapters, for `task-5` and plan 04.
- Produces `SessionSupervisor.send(dojoId, message: TutorMessage)` and `SessionSupervisor.turn(dojoId): Effect<Turn>`, for plan 04.
- Produces `useDojoEvents(dojoId)`, `useTranscript(dojoId)` and `useSendMessage()`, the `Composer` component (`apps/client/src/ui/components/chat/Composer.tsx`) and `ChatThread` (`apps/client/src/ui/components/chat/ChatThread.tsx`), for `task-5`, plan 04 and plan 10.

## Reading context

- `docs/DESIGN.md:88-111` shows what the supervisor's consuming fiber does for each event.
- `docs/DESIGN.md:204-209` shows the subscription role and its rules.
- `docs/DESIGN.md:211` shows the composer's schema.
- `docs/SPEC.md:86-103` shows the phase and the turn.
- `docs/prototypes/create-dojo.html:295-340` shows the interview's thread and composer.

## Files affected

- `apps/server/src/domain/entities/transcript-entry.entity.ts`
- `apps/server/src/domain/repositories/transcript.repository.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/session/send-message.use-case.ts`, `get-transcript.use-case.ts`
- `apps/server/src/application/exceptions/session/tutor-still-working.exception.ts`, `apps/server/src/application/exceptions/dojo/dojo-not-found.exception.ts`
- `apps/server/src/infrastructure/controllers/session/send-message.controller.ts`, `get-transcript.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/session.routes.ts`, `session.routes.test.ts`
- `apps/server/src/infrastructure/repositories/transcript/fs-transcript.repository.ts`, `in-memory-transcript.repository.ts`, `transcript.repository.conformance.ts`, and their tests
- `apps/server/src/infrastructure/app.layer.ts`
- `packages/api-schema/src/dtos/session/*.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `topic.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/transcript.entity.ts`, `apps/client/src/domain/value-objects/message.vo.ts`, `apps/client/src/domain/repositories/session.repository.ts`
- `apps/client/src/infrastructure/repositories/session/ipc-session.repository.ts`, `in-memory-session.repository.ts`, `session.repository.conformance.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/application/queries/session/use-transcript.query.ts`, `apps/client/src/application/mutations/session/use-send-message.mutation.ts`
- `apps/client/src/ui/components/chat/Composer.tsx`, `ChatThread.tsx`, `TurnIndicator.tsx`
- `apps/client/src/routes/dojos.$dojoId.tsx`, `dojos.$dojoId.index.tsx`, `dojos.$dojoId.index.test.tsx`
- `package.json`, `package-lock.json`

## Blocked by

task-3
