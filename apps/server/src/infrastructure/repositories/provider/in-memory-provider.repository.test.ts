import { describe, expect, it } from "@effect/vitest";
import { ModelId } from "@dojo/api-schema";
import { Effect, Exit, Layer, Option, Ref, Scope, Stream } from "effect";
import { ModelInfo } from "../../../domain/entities/model-info.entity";
import {
  type ProviderEvent,
  ProviderRepository,
  type SessionSpec,
  SessionStarted,
  TextDelta,
} from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import { InMemoryProviderStore, layer } from "./in-memory-provider.repository";
import { providerRepositoryConformance } from "./provider.repository.conformance";

const pong: ReadonlyArray<ProviderEvent> = [
  SessionStarted.make({ nativeId: SessionNativeId.make("n1") }),
  TextDelta.make({ text: "pong" }),
  { _tag: "TurnEnded", reason: "completed" },
];

providerRepositoryConformance(
  Layer.effectDiscard(
    Effect.gen(function* () {
      const store = yield* InMemoryProviderStore;
      yield* store.script(pong);
      yield* Ref.set(store.models, [
        new ModelInfo({
          id: ModelId.make("haiku"),
          name: "Haiku 5.5",
          description: "Fastest",
          efforts: [],
        }),
      ]);
    }),
  ).pipe(Layer.provideMerge(layer)),
);

const spec: SessionSpec = {
  cwd: "/d",
  credentials: { method: "claude-code" },
  systemPrompt: "Teach.",
  model: Option.none(),
  effort: Option.none(),
  resume: Option.none(),
  mcp: { url: "http://127.0.0.1:4100/mcp", token: "t".repeat(64) },
  validateWrite: () => Effect.succeed([]),
};

describe("InMemoryProviderRepository", () => {
  describe("given a scripted session", () => {
    it.effect("should play its script and record what it received", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryProviderStore;
        const provider = yield* ProviderRepository;
        yield* store.script(pong);
        const scope = yield* Scope.make();

        // When
        const session = yield* provider.open(spec).pipe(Scope.provide(scope));
        yield* session.send([{ text: "ping" }]);
        const events = yield* session.events.pipe(Stream.take(3), Stream.runCollect);
        const whileOpen = yield* store.sessions;
        yield* Scope.close(scope, Exit.void);

        // Then
        expect({ events, whileOpen, afterClose: yield* store.sessions }).toEqual({
          events: pong,
          whileOpen: [
            {
              spec,
              received: [{ text: "ping" }],
              sends: [[{ text: "ping" }]],
              changes: [],
              interrupted: false,
              closed: false,
            },
          ],
          afterClose: [
            {
              spec,
              received: [{ text: "ping" }],
              sends: [[{ text: "ping" }]],
              changes: [],
              interrupted: false,
              closed: true,
            },
          ],
        });
      }).pipe(Effect.provide(layer)),
    );
  });

  describe("given two scripts", () => {
    it.effect("should give each session the next script in turn", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryProviderStore;
        const provider = yield* ProviderRepository;
        const second: ReadonlyArray<ProviderEvent> = [{ _tag: "TurnEnded", reason: "interrupted" }];
        yield* store.script(pong);
        yield* store.script(second);

        // When
        const first = yield* provider.open(spec);
        const next = yield* provider.open(spec);
        const played = yield* Effect.all([
          first.events.pipe(Stream.take(3), Stream.runCollect),
          next.events.pipe(Stream.take(1), Stream.runCollect),
        ]);

        // Then
        expect(played).toEqual([pong, second]);
      }).pipe(Effect.scoped, Effect.provide(layer)),
    );
  });

  describe("given events emitted after the session opened", () => {
    it.effect("should play them after its script", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryProviderStore;
        const provider = yield* ProviderRepository;
        yield* store.script([SessionStarted.make({ nativeId: SessionNativeId.make("n1") })]);
        const session = yield* provider.open(spec);

        // When
        yield* store.emit([{ _tag: "TurnEnded", reason: "completed" }]);
        const events = yield* session.events.pipe(Stream.take(2), Stream.runCollect);

        // Then
        expect(events).toEqual([
          { _tag: "SessionStarted", nativeId: "n1" },
          { _tag: "TurnEnded", reason: "completed" },
        ]);
      }).pipe(Effect.scoped, Effect.provide(layer)),
    );
  });

  describe("given two messages sent together", () => {
    it.effect("should record each, in order", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryProviderStore;
        const provider = yield* ProviderRepository;
        const session = yield* provider.open(spec);

        // When
        yield* session.send([{ text: "a" }, { text: "b" }]);

        // Then
        expect((yield* store.sessions).map((session) => session.received)).toEqual([
          [{ text: "a" }, { text: "b" }],
        ]);
      }).pipe(Effect.scoped, Effect.provide(layer)),
    );
  });

  describe("given an interrupt during a turn", () => {
    it.effect("should cut what it had not emitted, end the turn as interrupted and record it", () =>
      Effect.gen(function* () {
        // Given
        const store = yield* InMemoryProviderStore;
        const provider = yield* ProviderRepository;
        yield* store.script(pong);
        const session = yield* provider.open(spec);
        const before = yield* session.events.pipe(Stream.take(2), Stream.runCollect);

        // When
        yield* session.interrupt;
        const after = yield* session.events.pipe(Stream.take(1), Stream.runCollect);

        // Then
        expect({ before, after, sessions: yield* store.sessions }).toEqual({
          before: pong.slice(0, 2),
          after: [{ _tag: "TurnEnded", reason: "interrupted" }],
          sessions: [
            { spec, received: [], sends: [], changes: [], interrupted: true, closed: false },
          ],
        });
      }).pipe(Effect.scoped, Effect.provide(layer)),
    );
  });
});
