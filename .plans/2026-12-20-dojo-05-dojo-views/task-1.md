# Check the Dojo files the tutor writes

Each time the tutor writes or edits `MISSION.md`, `RESOURCES.md`, a learning record or a reference, the app checks the file against its contract. Any issues go back to the tutor with their lines, within the same turn, so it fixes the file at once. Learning records can't be edited once written: the sandbox hook refuses the write. When the write succeeds, the app reads the file again and tells the client which view changed.

## Acceptance criteria

Tested through the contract services' tests, the Claude adapter's hook callbacks, the supervisor with fakes (`in-memory-provider` scripting `FileWritten`, `in-memory-client-event`), and the file-system adapters' conformance suites.

- [ ] A valid mission parses to its parts. Example: `missionContract` on the `MISSION.md` in `docs/SPEC.md:176-184`, with its sections filled, gives `Valid({ name: "Rust para firmware en ESP32", why: "…", successLooksLike: ["…"], constraints: ["…"], outOfScope: ["…"] })`.
- [ ] A broken mission gives issues with lines. Example:
  - the same text without "## Constraints" gives `Issues([{ line: 7, message: "MISSION.md needs a \"## Constraints\" section after \"## Success looks like\"." }])`, where 7 is the line where the section should start;
  - "## Out of scope" before "## Constraints" gives an issue on the misplaced heading's line;
  - a file without a `#` heading gives `{ line: 1, message: "MISSION.md starts with a \"# \" heading: the Dojo's name." }`.
- [ ] Resources need exactly one primary. Example: `resourcesContract` on a file marking two resources `(primary)` gives an issue on the second one's line: "Exactly one resource is marked (primary)." With none marked, the issue sits on the "## To learn from" heading's line.
- [ ] Learning records follow their frontmatter rules. Example: `learningRecordContract({ text, number: 7, existing: [1, 2, 3, 4, 5, 6] })`:
  - gives `Valid({ number: 7, kind: "corrected", lesson: 2, supersedes: Some(5), title: "Asignar un String no lo copia", body })` for the record in `docs/SPEC.md:195-202`;
  - gives an issue with `kind: guessed`;
  - gives an issue with `kind: corrected` and no `lesson`;
  - gives an issue for `supersedes: 9`, since there is no record 9;
  - gives an issue for a file name that isn't `NNNN-<slug>.md`.
- [ ] References need a title. Example: `referenceContract` on text that doesn't start with `# ` gives `{ line: 1, message: "A reference starts with a \"# \" heading: its title." }`.
- [ ] Written learning records can't change. Example: with `/d/learning-records/0005-x.md` on disk, the `PreToolUse` callback for `Write` or `Edit` to it returns a deny with the reason "Learning records are never edited once written. Write a new one that supersedes it.". A `Write` to a new `0008-y.md` is allowed.
- [ ] The `PostToolUse` hook returns a file's issues. Example: after a `Write` of a `MISSION.md` without "## Constraints", the callback returns the spike's chosen output carrying `MISSION.md line 7: MISSION.md needs a "## Constraints" section after "## Success looks like".`. After a valid one it returns `{}`.
- [ ] A written file refreshes its view. Example: the fake scripting `FileWritten({ path: "<dojo>/MISSION.md" })` makes the client-event store gain `DojoFileChanged({ dojoId, seq, file: "mission" })`. A `FileWritten` of `NOTES.md` publishes nothing.
- [ ] The file-system adapters read the files. Example: the `MissionRepository` conformance suite, on a folder holding a `MISSION.md`, gives its raw text, and gives `None` without one. The same holds for `ResourcesRepository`, `LearningRecordRepository` (`list` and `get(number)`) and `ReferenceRepository` (`list` and `get(slug)`).

## Verification

- `npm test` covers every criterion
- `DOJO_LIVE_TESTS=1 npm test -- provider` covers the hook against the real SDK, through a conformance case that writes an invalid `MISSION.md` and sees the tutor rewrite it in the same turn

## Constraints

- The plan's Constraints on contracts, the hook's output, the issue text and `DojoFileChanged`.
- The repositories are read-only ports over the agent's files: `get` returns the raw text as an entity, and the contract services do the parsing. They are all `fs-` adapters on `node:fs/promises`, with `in-memory-` fakes.
- The contract services use `remark-parse`, `remark-frontmatter` and `yaml`, which `docs/DESIGN.md` § Departures allows in domain services.
- `ProviderEvent` gains `FileWritten { path }`, emitted on a successful `Write` or `Edit`. Plan 06 adds `FileWriteProgress`.
- `SessionSpec` gains `validateWrite(path, content): Effect<ReadonlyArray<string>>`, which the adapter calls from `PostToolUse`. The supervisor builds it from the contracts.
- The path policy gains the learning-record rule, given whether the target file exists. The adapter checks existence before calling it.

## Interfaces

- Consumes the "What the spike found" section and the fixtures from plan 03's `task-1`.
- Consumes `path-policy.service.ts`, the Claude adapter's hooks and `SessionSpec`, from plan 03's `task-2`.
- Consumes the supervisor's event loop and `ClientEventRepository`, from plan 03's `task-4`.
- Produces `missionContract(text): Valid<Mission> | Issues`, `resourcesContract(text)`, `learningRecordContract({ text, number, existing })` and `referenceContract(text)`, in `apps/server/src/domain/services/*-contract.service.ts`, for `task-2`, `task-3` and `task-4`.
- Produces `MissionRepository`, `ResourcesRepository`, `LearningRecordRepository` and `ReferenceRepository`, with their adapters, for `task-2`, `task-3` and `task-4`.
- Produces `Api.DojoFileChangedDto`, for `task-2`'s subscription.

## Reading context

- `docs/SPEC.md:169-212` shows every contract and the refresh rule.
- `docs/DESIGN.md:67-74` shows the contract services and the domain-import departure.
- `docs/DESIGN.md:47-62` shows the read-only aggregates and their ports.

## Files affected

- `apps/server/src/domain/services/mission-contract.service.ts`, `resources-contract.service.ts`, `learning-record-contract.service.ts`, `reference-contract.service.ts`, and their tests
- `apps/server/src/domain/services/path-policy.service.ts`, `path-policy.service.test.ts`
- `apps/server/src/domain/entities/mission.entity.ts`, `resources.entity.ts`, `learning-record.entity.ts`, `reference.entity.ts`
- `apps/server/src/domain/repositories/mission.repository.ts`, `resources.repository.ts`, `learning-record.repository.ts`, `reference.repository.ts`
- `apps/server/src/domain/repositories/provider.repository.ts`
- `apps/server/src/infrastructure/repositories/files/fs-mission.repository.ts`, `fs-resources.repository.ts`, `fs-learning-record.repository.ts`, `fs-reference.repository.ts`, their `in-memory-` fakes, conformance suites and tests
- `apps/server/src/infrastructure/repositories/provider/claude-provider.repository.ts`, `claude-provider.repository.test.ts`, `in-memory-provider.repository.ts`, `provider.repository.conformance.ts`
- `apps/server/src/application/supervisors/session/session.supervisor.ts`
- `apps/server/src/infrastructure/app.layer.ts`
- `packages/api-schema/src/dtos/files/dojo-file-changed.dto.ts`, `packages/api-schema/src/index.ts`
- `package.json`, `package-lock.json`

## Blocked by

none
