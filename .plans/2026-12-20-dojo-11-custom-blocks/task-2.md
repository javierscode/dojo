# Record answers from custom blocks

An answer block records what the learner does. `dojo.setAnswer(v)` saves the block's answer, and the panel head turns "Answered". `dojo.setState(v)` saves the block's UI state, so the block comes back as it was. Both reach the block again in `init`. Finishing the lesson sends each answer to the tutor. Afterwards the answer blocks reload read-only, with "Read-only" in the head and the tutor's feedback as the footer, while figures stay live.

## Acceptance criteria

Tested through the `saveBlockAnswer`, `saveBlockState` and `finishLesson` controllers with fakes (`in-memory-lesson-file`, `in-memory-lesson-progress`, the fake provider), the bridge script in a DOM test, and page tests of `/dojos/$dojoId/lessons/$number` with a fake iframe bridge.

- [ ] `init` carries the saved answer and state. Example: with `answers.order = { value: [0, 1, 2, 3] }` and `uiState.order = { step: 2 }`, the bridge's first message to `order` is `{ dojo: "init", answer: [0, 1, 2, 3], state: { step: 2 }, readOnly: false, theme: "light" }`.
- [ ] `setAnswer` saves the answer. Example: the block sends `{ dojo: "answer", value: [3, 1, 0, 2] }`. Then `.dojo/lessons/0001-ownership.json` holds `answers.order = { value: [3, 1, 0, 2] }`, and the head shows "Answered" with a check.
- [ ] `setAnswer` throws in the frame where it can't answer. Example: in a figure, or with `readOnly: true`, `dojo.setAnswer(1)` throws an `Error`, and no message leaves the frame.
- [ ] The server refuses answers it can't take. Example: `saveBlockAnswerController({ dojoId, number: 1, blockId: "fig", value: 1 })` on a figure gives `{ status: 409, body: { _tag: "BlockNotAnswerable" } }`, and on a finished lesson `{ status: 409, body: { _tag: "LessonFinished" } }`.
- [ ] `setState` saves the UI state, also when read-only. Example: three `{ dojo: "state", … }` messages within 500 ms make one `saveBlockState` call with the last value. On a finished lesson, `saveBlockStateController` still gives `{ status: 200 }`.
- [ ] The finish payload carries the answer. Example: finishing lesson 1 sends the tutor an entry `{ "id": "order", "type": "custom", "answer": [3, 1, 0, 2] }`. An answer block without an answer sends `{ "id": "order", "type": "custom", "unanswered": true }`.
- [ ] After finishing, answer blocks reload read-only. Example: once the lesson is finished, `order` reloads, its `init` has `readOnly: true`, and the head shows "Read-only" with a lock.
- [ ] The feedback is the block's footer. Example: after `give_feedback` with `{ blockId: "order", verdict: "partial", comment: "…" }`, the panel shows the footer as other blocks do.
- [ ] Figures stay live. Example: after finishing, a figure's `init` has `readOnly: false`, and it isn't reloaded.

## Verification

- `npm test` covers every criterion
- In `npm run dev`, answer a block, reload the window, and see it come back with the answer and its state

## Constraints

- The plan's Constraints on the bridge.
- `answers[blockId]` is `{ value }` for a `custom` block. `value` and the UI state are any JSON value, capped at 64 KiB once serialised. A bigger one is refused with `{ status: 400, body: { _tag: "InvalidRequest" } }`.
- `setState` is debounced in the client for 300 ms before the mutation runs (`docs/DESIGN.md:213`).
- The bridge script defines `window.dojo` with `answer`, `state`, `readOnly`, `setAnswer`, `setState` and `ask` before the block's own scripts run.

## Interfaces

- Consumes `BlockBridge` and `CustomBlockFrame`, from `task-1`.
- Consumes `LessonProgress`, from plan 06's `task-3`, `finishPayload` and `BlockFooter`, from plan 07's `task-3`, and the feedback, from plan 07's `task-4`.
- Produces `LessonProgress.saveBlockAnswer(blockId, value)` and `LessonProgress.saveBlockState(blockId, value)`.
- Produces `Api.SaveBlockAnswerRequestDto` and `Api.SaveBlockStateRequestDto`, and the client mutations `useSaveBlockAnswer()` and `useSaveBlockState()`.

## Reading context

- `docs/SPEC.md:82` shows a `custom` block's answer in the finish payload.
- `docs/SPEC.md:224-235` shows the `custom` API and the read-only reload.
- `docs/prototypes/custom-block.html:221-235` shows the bridge.
- `docs/prototypes/custom-block.html:261-262` shows "Answered" and "Read-only".

## Files affected

- `apps/server/src/domain/entities/lesson-progress.entity.ts`, `lesson-progress.entity.test.ts`
- `apps/server/src/domain/services/finish-payload.service.ts`, `finish-payload.service.test.ts`
- `apps/server/src/domain/exceptions/block-not-answerable.exception.ts`
- `apps/server/src/application/use-cases/lesson/save-block-answer.use-case.ts`, `save-block-state.use-case.ts`
- `apps/server/src/infrastructure/controllers/lesson/save-block-answer.controller.ts`, `save-block-state.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/lesson.routes.ts`, `lesson.routes.test.ts`
- `apps/server/src/infrastructure/electron/block-bridge.script.ts`, `block-bridge.script.test.ts`
- `packages/api-schema/src/dtos/lesson/save-block-answer-request.dto.ts`, `save-block-state-request.dto.ts`, `lesson.dto.ts`, `packages/api-schema/src/dtos/shared/channel.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/repositories/lesson.repository.ts`
- `apps/client/src/infrastructure/repositories/lesson/ipc-lesson.repository.ts`, `in-memory-lesson.repository.ts`
- `apps/client/src/application/mutations/lesson/use-save-block-answer.mutation.ts`, `use-save-block-state.mutation.ts`
- `apps/client/src/ui/components/lesson/custom/CustomBlockFrame.tsx`, `CustomAnswerPanel.tsx`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-1
