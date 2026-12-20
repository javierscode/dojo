# Render custom blocks

`custom` blocks show their HTML. Main serves each block at `dojo-block://<dojoId>/<lesson>/<blockId>` with the block's own CSP, the theme CSS and the bridge. The lesson renders it in a sandboxed iframe sized to its content: a figure under the caption "Interactive figure" with a Reload button, or a numbered panel headed "Interactive" for a block marked `answer`. While the block loads, a skeleton holds its last known height. Changing the system appearance reloads the blocks in the new theme.

## Acceptance criteria

Tested through the protocol handler with fakes (`in-memory-lesson-file`, the supervisor's draft), page tests of `/dojos/$dojoId/lessons/$number` with the client fakes and a fake iframe bridge, and a smoke test against the built app.

- [ ] The handler serves a block with its CSP. Example: for lesson 1's block `order`, the handler gives `200`, `Content-Type: text/html; charset=utf-8`, the plan's CSP header exactly, and a body holding the theme CSS, then the bridge script, then the block's HTML.
- [ ] The handler refuses what isn't a block. Example: `dojo-block://<dojoId>/1/missing`, `dojo-block://<dojoId>/9/order` and `dojo-block://<dojoId>/1/..%2F..%2Fdojo.json` each give `404`.
- [ ] The handler serves a draft's closed blocks. Example: with lesson 2's draft holding a closed fence ```` ```custom id=fig ```` and an unclosed one `id=late`, `dojo-block://<dojoId>/2/fig` gives `200`, and `dojo-block://<dojoId>/2/late` gives `404`.
- [ ] The iframe is sandboxed. Example: the block `order` renders `<iframe sandbox="allow-scripts" src="dojo-block://<dojoId>/1/order" title="Interactive: order">`, with no `allow-same-origin`.
- [ ] The block's height sizes the iframe. Example: after the fake bridge sends `{ dojo: "height", value: 190 }`, the iframe's height is `190px`. A height of `12` gives `40px`, the minimum.
- [ ] A skeleton holds the last known height while loading. Example: reloading a block last seen at 190px shows a skeleton 190px tall until its first height message.
- [ ] A figure shows its caption. Example: a `custom` block without `answer` shows "Interactive figure" under the frame, and a button with the tooltip "Reload" that reloads the iframe.
- [ ] An answer block shows its panel head. Example: a `custom` block marked `answer` is a numbered panel with the head "Interactive" and the status "Not answered".
- [ ] A theme change reloads the blocks. Example: when `prefers-color-scheme` changes to dark, each block's iframe reloads and its `init` carries `theme: "dark"`.
- [ ] Messages from elsewhere are ignored. Example: a `{ dojo: "height", value: 500 }` posted from another window leaves the iframe's height unchanged.
- [ ] A block can load a library from a CDN. Example: in the smoke test, a lesson whose block loads a script from `https://cdn.jsdelivr.net` and draws with it reports a height above 40.

## Verification

- `npm test` covers every criterion except the CDN one
- `npm run smoke` runs `smoke/custom-block.smoke.ts`, which needs network access
- In `npm run dev`, open a lesson with a figure and an answer block, and check the console shows no CSP errors from the app's own page

## Constraints

- The plan's Constraints on the scheme, the CSP, the response, the sandbox and the bridge.
- The iframe never scrolls inside: its height follows the block's reports.
- The bridge reports the body's height on `load` and on every resize, through a `ResizeObserver`.
- Heights are remembered per block in the client, for the skeleton, while the app runs.

## Interfaces

- Consumes `CustomBlock` and `CustomBlockShell`, from plan 06's `task-3`, and the supervisor's draft and `DraftUpdated`, from plan 06's `task-4`.
- Consumes `frame-src dojo-block:` in the app's CSP, from plan 01's `task-2`.
- Produces `BlockBridge` in `apps/client/src/ui/components/lesson/custom/BlockBridge.ts`, with `send(message)` and `onMessage(kind, handler)`, filtered by its iframe's `contentWindow`, for `task-2` and `task-3`.
- Produces `CustomBlockFrame` in `apps/client/src/ui/components/lesson/custom/CustomBlockFrame.tsx`, with `onFailure` and `readOnly` props, for `task-2` and `task-3`.
- Produces `blockBridgeMessage` and `hostBridgeMessage` Schemas in `packages/api-schema/src/dtos/lesson/block-bridge.dto.ts`.

## Reading context

- `docs/DESIGN.md:173-186` shows the scheme, the CSP, why not `srcdoc`, the sandbox and the bridge.
- `docs/SPEC.md:222-235` shows the `custom` block and its API.
- `docs/prototypes/custom-block.html:129-130` shows the decision record.
- `docs/prototypes/custom-block.html:221-235` shows the bridge and the theme variables.
- `docs/prototypes/custom-block.html:248-262` shows the skeleton, the figure and the status.

## Files affected

- `apps/server/src/infrastructure/electron/dojo-block.protocol.ts`, `dojo-block.protocol.test.ts`
- `apps/server/src/infrastructure/electron/block-bridge.script.ts`, `block-theme.css.ts`
- `apps/server/src/main.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/lesson/get-block-html.use-case.ts`
- `packages/api-schema/src/dtos/lesson/block-bridge.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/ui/components/lesson/custom/BlockBridge.ts`, `CustomBlockFrame.tsx`, `CustomFigure.tsx`, `CustomAnswerPanel.tsx`
- `apps/client/src/ui/components/lesson/CustomBlockShell.tsx`, `LessonPage.tsx`
- `apps/client/src/domain/states/block-heights.state.ts`
- `apps/client/src/routes/dojos.$dojoId.lessons.$number.test.tsx`
- `smoke/custom-block.smoke.ts`

## Blocked by

none
