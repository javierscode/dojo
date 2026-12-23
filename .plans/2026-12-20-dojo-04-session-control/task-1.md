# Queue messages and stop the turn

The composer stays enabled while the tutor works. A message sent then shows in the thread as "Queued", can be deleted until it goes, and reaches the tutor when its turn ends, with everything queued going in order as one turn. Meanwhile the send button becomes Stop, and Stop or ⌘. interrupts the turn through the SDK: what the tutor already wrote stays, and the queue goes at once.

## Acceptance criteria

Tested through the `sendMessage`, `deleteQueuedMessage` and `stopTurn` controllers (the supervisor behind them) with fakes, and page tests of `/dojos/$dojoId/` with scripted server events.

- [ ] A message sent during the tutor's turn is queued. Example: while the fake's turn is open, `sendMessageController({ dojoId, text: "Y en no_std?" })` gives `{ status: 202, body: { queued: { id } } }`. The provider store's `received` doesn't gain it, and the transcript gains a `MessageQueued { id, text }`.
- [ ] The queue goes when the turn ends, in order, as one turn. Example: with "a" and then "b" queued, the fake's `TurnEnded("completed")` makes the provider store receive `[{ text: "a" }, { text: "b" }]` together. The transcript gains `QueuedMessageSent` for both ids, and the turn goes back to `tutor`.
- [ ] A queued message can be deleted until it goes. Example: `deleteQueuedMessageController({ dojoId, id })` gives `{ status: 200, body: {} }`, the transcript gains `QueuedMessageDeleted { id }`, and the message never reaches the provider. After it went, the same call gives `{ status: 409, body: { _tag: "MessageAlreadySent" } }`.
- [ ] Stop interrupts and sends the queue at once. Example: `stopTurnController({ dojoId })` during the tutor's turn calls the session's `interrupt` once. The fake then emits `TurnEnded("interrupted")`, the queued messages go at once, and the text already streamed stays in the transcript. On the learner's turn, it gives `{ status: 409, body: { _tag: "TutorNotWorking" } }`.
- [ ] The page shows the queue and Stop. Example: while the tutor works:
  - sending "a" shows it with "Queued" and a delete button, whose tooltip is "Delete";
  - the send button reads "Stop", with the tooltip "Stop (⌘.)";
  - ⌘. calls `session.stop`;
  - deleting "a" removes it from the thread.

## Verification

- `npm test` covers every criterion

## Constraints

- The plan's Constraints on channels and the provider port's `interrupt`.
- The queue lives in the supervisor's per-Dojo state, and the transcript records it (`MessageQueued`, `QueuedMessageSent`, `QueuedMessageDeleted`), so a restart shows what was queued and what went. A message still queued when the app quits stays queued: the next launch reads the queue back from the transcript with the session, and it goes with the next turn the learner starts, by writing or with "Try again". (This reverses the first decision, which dropped it on the next launch: a failed turn holds the queue with no tutor working, so a quit then asks nothing and the learner's text would be lost.)
- Each queued message keeps its own segments when it goes. The session receives the queue as one `SDKUserMessage` holding each message's segments in order, so it is one turn: the CLI runs consecutive `SDKUserMessage`s as separate turns.
- Plan 03's `TutorStillWorking` 409 on `session.send` goes away.

## Interfaces

- Consumes `SessionSupervisor.send`, `SessionSupervisor.turn`, `TranscriptRepository`, `useSendMessage()`, `Composer` and `ChatThread`, from plan 03.
- Produces `ProviderSession.interrupt: Effect<void, InfrastructureException>` on the port, the Claude adapter (`query.interrupt()`) and the fake (the store records `interrupted: true`, and the fake emits `TurnEnded("interrupted")`), for plan 06, which drops a draft on Stop.
- Produces `SessionSupervisor.stop(dojoId)` and `SessionSupervisor.deleteQueued(dojoId, id)`.

## Reading context

- `docs/SPEC.md:309` shows the queue and Stop rules.
- `docs/DESIGN.md:105-109` shows the supervisor's queue and Stop rules.
- `docs/prototypes/model-effort.html:205-215` shows Stop in the composer while the tutor works.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `in-memory-provider.repository.ts`, `provider.repository.conformance.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/session/send-message.use-case.ts`, `delete-queued-message.use-case.ts`, `stop-turn.use-case.ts`
- `apps/server/src/application/exceptions/session/message-already-sent.exception.ts`, `tutor-not-working.exception.ts`
- `apps/server/src/infrastructure/controllers/session/send-message.controller.ts`, `delete-queued-message.controller.ts`, `stop-turn.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/session.routes.ts`, `session.routes.test.ts`
- `packages/api-schema/src/dtos/session/*.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/transcript.entity.ts`, `apps/client/src/domain/repositories/session.repository.ts`
- `apps/client/src/infrastructure/repositories/session/ipc-session.repository.ts`, `in-memory-session.repository.ts`
- `apps/client/src/application/mutations/session/use-delete-queued-message.mutation.ts`, `use-stop-turn.mutation.ts`
- `apps/client/src/application/subscriptions/session/use-dojo-events.subscription.ts`
- `apps/client/src/ui/components/chat/Composer.tsx`, `ChatThread.tsx`, `QueuedMessage.tsx`
- `apps/client/src/routes/dojos.$dojoId.index.test.tsx`

## Blocked by

none
