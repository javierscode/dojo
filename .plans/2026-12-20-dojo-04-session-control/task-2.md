# Choose the model and effort

The composer holds one chip naming the model and its effort, such as "Sonnet 5.5 High", or only "Sonnet 5.5" on Default. It opens one menu, headed "Claude":
- the models the SDK offers, each with its description;
- under them, the effort as a row of segments with the levels that model supports, a note on the chosen level, and "Reset to default". A model without effort shows no row.

Picking keeps the menu open, and Esc or a click outside closes it. The choice is stored in the Dojo and applies to the live session from the tutor's next turn: during the tutor's turn the menu says so. A new session starts with the Dojo's last model and effort.

## Acceptance criteria

Tested through the `listModels` and `setModelAndEffort` controllers with fakes, the supervisor through `createDojo` and `sendMessage`, the Claude adapter's live test, and page tests of `/dojos/$dojoId/`.

- [ ] The models come from the provider. Example: the provider fake seeded with `[{ id: "sonnet", name: "Sonnet 5.5", description: "Balanced", efforts: ["low", "medium", "high", "xhigh", "max"] }, { id: "haiku", name: "Haiku 5.5", description: "Fastest", efforts: [] }]` makes `listModelsController({})` give `{ status: 200, body: [same two] }`.
- [ ] Setting a model and its effort stores them and applies them to the live session. Example: `setModelAndEffortController({ dojoId, model: "sonnet", effort: "high" })` gives `{ status: 200, body: { model: "sonnet", effort: "high" } }`. The Dojo store holds both, and the live session's fake store records `setModel("sonnet")` and `setEffort(Some("high"))`.
- [ ] Default sends no level. Example: `{ dojoId, model: "sonnet", effort: null }` stores `effort: null` and records `setEffort(None)`. In the Claude adapter that is `applyFlagSettings({ effortLevel: null })`.
- [ ] A level the model doesn't support is refused. Example: `{ dojoId, model: "haiku", effort: "high" }` gives `{ status: 422, body: { _tag: "EffortNotSupported" } }`, and nothing is stored.
- [ ] A new session inherits the Dojo's choice. Example: a Dojo stored with `model: "sonnet"` and `effort: "xhigh"`, whose session opens on its next send, opens with `spec.model` `Some("sonnet")` and `spec.effort` `Some("xhigh")`.
- [ ] The chip and menu show the choice. Example:
  - With `model: "sonnet"` and `effort: "high"`, the chip reads "Sonnet 5.5 High", with the tooltip "Change model and effort".
  - Opening it shows the header "Claude" and both models with their descriptions.
  - It shows the radiogroup "Effort" with "Low", "Med", "High", "X-High" and "Max", "High" checked, and the note "Careful lessons and feedback".
  - It shows a "Reset to default" button.
- [ ] Picking keeps the menu open, and Esc closes it. Example: clicking "X-High" calls `dojo.setModelAndEffort` with `effort: "xhigh"`, and the menu stays open with the note "Harder topics, slower". Esc closes it.
- [ ] Default and models without effort. Example:
  - Clicking "Reset to default" makes the chip read "Sonnet 5.5", and the button reads "Default, the model decides".
  - Picking "Haiku 5.5" hides the effort row.
- [ ] The menu says when a change waits for the next turn. Example: while the tutor works, the open menu shows "Your tutor is working. A change applies from its next turn."
- [ ] Live: the SDK lists the models. Example: with `DOJO_LIVE_TESTS=1`, the Claude adapter's `listModels` returns at least one model, and each has a non-empty `name`.

## Verification

- `npm test` covers every criterion but the live one
- `DOJO_LIVE_TESTS=1 npm test -- provider` covers the live criterion

## Constraints

- The plan's Constraints on the provider port, `SessionSpec` and `dojo.json`.
- `listModels` reads `supportedModels()` through a probe session with the connection in use, like plan 02's login check, and caches the result per runtime and connection method.
- `ModelInfo` maps:
  - the SDK's `value` to `id`;
  - `displayName` to `name`;
  - `description` as it is;
  - `supportedEffortLevels` to `efforts`, which is empty when `supportsEffort` is false.
- Levels, from `docs/prototypes/model-effort.html:140-147`:

  | Level | Segment | Name (chip, tooltip) | Note |
  |---|---|---|---|
  | `low` | "Low" | "Low" | "Quick answers, less thinking" |
  | `medium` | "Med" | "Medium" | "A good balance for chatting" |
  | `high` | "High" | "High" | "Careful lessons and feedback" |
  | `xhigh` | "X-High" | "Extra high" | "Harder topics, slower" |
  | `max` | "Max" | "Max" | "The most thorough, the slowest" |
  | Default | (none) | (none) | "The model decides" |

  Each segment's tooltip is "<Name>: <note>".
- The model dot is `#D97757`. The menu's footer is "More providers later".
- The chip replaces plan 02's "No model yet" once a connection is in use. In the launcher, before a Dojo exists, it shows the model `listModels` lists first, with Default effort.
- The launcher passes the chip's choice to `createDojo`, which stores it in the new Dojo.

## Interfaces

- Consumes `SessionSpec`, `ProviderSession` and the provider fake, from plan 03's `task-2`.
- Consumes `Dojo`, `DojoRepository`, `createDojo` and `Composer`, from plan 03.
- Produces `ProviderRepository.listModels: Effect<ReadonlyArray<ModelInfo>, InfrastructureException>`, and `ProviderSession.setModel` and `setEffort`, on the port, the Claude adapter and the fake.
- Produces `Api.ModelDto` (`{ id, name, description, efforts }`), `Api.SetModelAndEffortRequestDto` and `Api.EffortNotSupportedErrorDto`, and the client hooks `useModels()` and `useSetModelAndEffort()`.
- Produces `ModelChip` in `apps/client/src/ui/components/chat/ModelChip.tsx`, for plan 08's read-only bar, which hides it.

## Reading context

- `docs/prototypes/model-effort.html:116-120` shows the decision record.
- `docs/prototypes/model-effort.html:135-200` shows the models, levels, menu and chip markup.
- `docs/SPEC.md:51` shows the model and effort rules.
- `docs/SPEC.md:308` shows the selector's behaviour.

## Files affected

- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/domain/entities/dojo.entity.ts`, `apps/server/src/domain/entities/model-info.entity.ts`
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `in-memory-provider.repository.ts`, `provider.repository.conformance.ts`
- `apps/server/src/infrastructure/repositories/dojo/fs-dojo.repository.ts`, `in-memory-dojo.repository.ts`, `dojo.repository.conformance.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/application/use-cases/connection/list-models.use-case.ts`, `apps/server/src/application/use-cases/dojo/set-model-and-effort.use-case.ts`, `create-dojo.use-case.ts`
- `apps/server/src/application/exceptions/dojo/effort-not-supported.exception.ts`
- `apps/server/src/infrastructure/controllers/connection/list-models.controller.ts`, `apps/server/src/infrastructure/controllers/dojo/set-model-and-effort.controller.ts`, and their tests
- `apps/server/src/infrastructure/routes/connection.routes.ts`, `dojo.routes.ts`, and their tests
- `packages/api-schema/src/dtos/connection/model.dto.ts`, `packages/api-schema/src/dtos/dojo/set-model-and-effort-request.dto.ts`, `effort-not-supported-error.dto.ts`, `create-dojo-request.dto.ts`, `packages/api-schema/src/index.ts`
- `apps/client/src/domain/entities/model.entity.ts`, and the client's connection and Dojo ports and adapters
- `apps/client/src/application/queries/connection/use-models.query.ts`, `apps/client/src/application/mutations/dojo/use-set-model-and-effort.mutation.ts`
- `apps/client/src/ui/components/chat/ModelChip.tsx`, `ModelMenu.tsx`, `Composer.tsx`, `apps/client/src/ui/components/launcher/Launcher.tsx`
- `apps/client/src/routes/dojos.$dojoId.index.test.tsx`, `index.test.tsx`

## Blocked by

none
