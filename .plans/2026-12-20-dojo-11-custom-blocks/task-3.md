# Recover from a block that fails

A block that throws, reports an error, or never reports its height is replaced by a notice: "This interactive block didn't load", a line saying the rest of the lesson is fine, and the error. "Reload" tries again. "Tell your tutor" puts the error into the composer as a passage from that block. A working block can do the same with `dojo.ask(text)`.

## Acceptance criteria

Tested through page tests of `/dojos/$dojoId/lessons/$number` with a fake iframe bridge and fake timers, and the bridge script in a DOM test.

- [ ] An error message shows the notice. Example: after `{ dojo: "error", message: "ReferenceError: STEPS is not defined" }`, the block shows "This interactive block didn't load", "The rest of the lesson is fine. The tutor can fix it if you tell it what happened.", the error in a `pre`, and the buttons "Reload" and "Tell your tutor".
- [ ] An uncaught error reaches the notice. Example: in the DOM test, a block whose script runs `throw new ReferenceError("STEPS is not defined")` makes the bridge post `{ dojo: "error", message: "ReferenceError: STEPS is not defined" }`.
- [ ] Silence is a failure. Example: a block that sends nothing for 5 seconds after loading shows the notice with the error "The block didn't report its size within 5 seconds."
- [ ] "Reload" tries again. Example: clicking "Reload" replaces the notice with the skeleton and a fresh iframe, and a height message then shows the block.
- [ ] "Tell your tutor" quotes the error. Example: clicking it on lesson 1's block `order` adds a token to the composer whose tooltip is "Lesson 1, interactive 02: ReferenceError: STEPS is not defined", and focuses the composer.
- [ ] `dojo.ask` quotes from the block. Example: `{ dojo: "ask", text: "¿Por qué crece al doble?" }` from the figure `fig` adds a token with the source `{ _tag: "LessonBlock", lesson: 1, blockId: "fig", label: "figure" }`. Sending it makes the session receive `<passage lesson="1" block="fig">¿Por qué crece al doble?</passage>`.

## Verification

- `npm test` covers every criterion
- In `npm run dev`, open a lesson whose block throws, press "Tell your tutor", send, and see the tutor fix the block

## Constraints

- The plan's Constraints on the bridge and failure.
- `ask` text follows the passage cap from plan 10: 2000 characters plus "…".
- The label of an answer block is "interactive" and its panel number. A figure's is "figure".

## Interfaces

- Consumes `BlockBridge` and `CustomBlockFrame`'s `onFailure`, from `task-1`.
- Consumes `PassageSource` and `useAskAboutSelection()`, from plan 10's `task-1`.

## Reading context

- `docs/SPEC.md:84` shows that `dojo.ask(text)` makes a passage.
- `docs/SPEC.md:232` shows `dojo.ask`.
- `docs/prototypes/custom-block.html:248-253` shows the broken block's notice.

## Files affected

- `apps/server/src/infrastructure/electron/block-bridge.script.ts`, `block-bridge.script.test.ts`
- `apps/client/src/ui/components/lesson/custom/BrokenBlock.tsx`, `CustomBlockFrame.tsx`
- `apps/client/src/application/hooks/chat/use-ask-about-selection.hook.ts`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`

## Blocked by

task-1
