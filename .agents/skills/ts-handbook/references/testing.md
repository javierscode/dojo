# Testing

Tests prove behaviour. They call what a client calls, a controller or a page, and assert what the client gets back and what changed. You can then refactor the code underneath without touching them.

## Shared rules

- **Place.** A test sits beside the file it tests, as `<file>.test.ts` or `<file>.test.tsx`.
- **Names.** One outer `describe` names the subject, such as `archivePlaylistController`, `PlaylistPage` or `PlaylistName`. Inside it, each precondition gets one `describe("given ...")`, and the happy path goes under `given a valid request`. Each `it("should ...")` names the outcome with the action's verb on success, as in `should archive it`, with `fail` on an error, as in `should fail to archive it`, and with `skip` or `ignore` on a tolerated no-op.
- **Body.** Each test body has three blocks, marked `// Given`, `// When` and `// Then`. Given builds the test's own fakes and mothers inline and seeds them, so a reader sees every dependency without leaving the test. When makes the one call under test. Then asserts the result, then the side effects.
- **Isolation.** An Effect test runs with `it.effect` and provides its own layers with `Effect.provide(layer)` at its end. The `layer(...)` helper of `@effect/vitest` shares one instance across a block, so a seed in one test shows up in the next.
- **Asserts.** Each assert compares a whole value in one `expect(...).toEqual(...)`, such as the whole `{ status, body }`, the whole collection in a fake's store, or the whole screen state that matters.
- **Mothers.** A `<name>.mother.ts` sits beside what it builds and exports `create(overrides)` with fixed, valid defaults, so a reader finds every expected value in the test itself. Entity mothers sit with the entity, and DTO mothers with the DTO, request DTOs included, as in `archive-playlist-request.mother.ts`.
- **Time.** Tests set and move time with `TestClock`.

## Fakes

- A fake is the `in-memory-<concept>.repository.ts` adapter of a port, a hand-written `Layer`. Mocks and spies stay out of the codebase.
- It exports `layer`, which provides the port and a store service through `Layer.provideMerge`. The store service, such as `InMemoryPlaylistStore`, is a `Context.Service` over a `Ref` of entities, so a test can read the whole collection.
- A test seeds the store with entities and asserts the whole collection through it.
- A fake may export a `layerFailing` whose every method fails with `InfrastructureException`, for the tests of that path.
- A fake of a frontend port fails with the frontend exception the API would cause, such as `PlaylistNotFoundException` for a missing record.

## Conformance suites

- `<concept>.repository.conformance.ts` exports one function that registers the port's behaviour as tests for any layer: `playlistRepositoryConformance(layer)`.
- Every adapter of the port runs it from its own test file: the fake with nothing else, the real adapter against a disposable instance of its real dependency, fresh on every run. The project chooses how that instance starts, such as a container, a CI service or a temporary file for an embedded database. The frontend's HTTP adapter runs it against a stub server answering with the API's response and error DTOs.
- When a fake and its real adapter disagree, the suite goes red on one of them. Fix the side that is wrong and keep the suite as the definition of the port.
- A real adapter's own test file adds only what the suite cannot express: row mapping edge cases, ordering, conflicts.

## Value object tests

- Each VO's own `.vo.test.ts` tests every accepted and every rejected kind of input, and asserts the exact decoded value or the failure.
- Ranges and formats use `it.effect.prop` with a `Schema` as the arbitrary, so hundreds of inputs and their shrunk counterexamples cover the rule.
- Each endpoint's acceptance tests include one invalid input, which proves the mapping of `SchemaError` to 400. The rules themselves stay in the VO tests.

## Backend acceptance tests

- An acceptance test calls the controller with raw input, provides the fakes, and asserts the whole response and the stores.
- Test a use case directly only when its logic is too intricate to reach through the controller, and follow the same rules. Before adding one, check the controller's tests do not already cover it.
- A route has one test in `<agg>.routes.test.ts`. It sends one in-process request on the happy path through the framework's own test client, and proves that the method and path reach the controller. Behaviour stays in the controller's tests.

## Frontend acceptance tests

- An acceptance test renders the page at its URL through the router's in-memory setup, inside `RuntimeProvider` over a runtime built from the fakes, with a fresh `QueryClient`. When the router has none, as in Next.js, the test renders the page with its params as props. It drives the page through queries by role and simulated user events, and asserts what the user sees and what reached the fake's store.
- Page tests leave out behaviour that depends on real layout, such as measurements, scrolling or intersection.
- Test a component on its own only when its presentational logic is too intricate to cover through the page.
