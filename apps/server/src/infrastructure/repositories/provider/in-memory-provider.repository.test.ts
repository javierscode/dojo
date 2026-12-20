import { describe, expect, it } from "@effect/vitest";
import { ModelId } from "@dojo/api-schema";
import { Effect, Exit, Layer, Option, Ref, Scope, Stream } from "effect";
import { ModelInfo } from "../../../domain/entities/model-info.entity";
import {
  ProviderRepository,
  type SessionSpec,
  SessionStarted,
  TextDelta,
  TurnEnded,
} from "../../../domain/repositories/provider.repository";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";
import { InMemoryProviderStore, layer } from "./in-memory-provider.repository";
import { providerRepositoryConformance } from "./provider.repository.conformance";

const pong = [
  SessionStarted.make({ nativeId: SessionNativeId.make("n1") }),
  TextDelta.make({ text: "pong" }),
  TurnEnded.make({ reason: "completed" }),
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
        yield* session.send({ text: "ping" });
        const events = yield* session.events.pipe(Stream.take(3), Stream.runCollect);
        const whileOpen = yield* store.sessions;
        yield* Scope.close(scope, Exit.void);

        // Then
        expect({ events, whileOpen, afterClose: yield* store.sessions }).toEqual({
          events: pong,
          whileOpen: [{ spec, received: [{ text: "ping" }], changes: [], closed: false }],
          afterClose: [{ spec, received: [{ text: "ping" }], changes: [], closed: true }],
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
        const second = [TurnEnded.make({ reason: "interrupted" })];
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
});
