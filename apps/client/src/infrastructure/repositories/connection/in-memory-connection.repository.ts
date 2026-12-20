import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { InvalidApiKeyException } from "../../../domain/exceptions/invalid-api-key.exception";
import { NoApiKeyException } from "../../../domain/exceptions/no-api-key.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

/** Main as the renderer sees it: the connection, the keys Anthropic would accept, and whether this Mac has a Claude Code login. */
export class InMemoryConnectionStore extends Context.Service<
  InMemoryConnectionStore,
  {
    readonly connection: Ref.Ref<Connection>;
    readonly workingApiKeys: Ref.Ref<ReadonlyArray<string>>;
    readonly claudeCodeLogin: Ref.Ref<boolean>;
  }
>()("client/infrastructure/repositories/connection/InMemoryConnectionStore") {}

const storeLayer = Layer.effect(
  InMemoryConnectionStore,
  Effect.gen(function* () {
    return InMemoryConnectionStore.of({
      connection: yield* Ref.make(new Connection({ inUse: null, hasApiKey: false })),
      workingApiKeys: yield* Ref.make<ReadonlyArray<string>>([]),
      claudeCodeLogin: yield* Ref.make(false),
    });
  }),
);

export const layer = Layer.effect(
  ConnectionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryConnectionStore;
    const putInUse = (connection: Connection) =>
      Ref.set(store.connection, connection).pipe(Effect.as(connection));
    return ConnectionRepository.of({
      get: Ref.get(store.connection),
      checkClaudeCodeLogin: Ref.get(store.claudeCodeLogin),
      saveApiKey: (input) =>
        Effect.gen(function* () {
          const working = yield* Ref.get(store.workingApiKeys);
          if (!working.includes(input.key)) return yield* new InvalidApiKeyException();
          return yield* putInUse(new Connection({ inUse: "api-key", hasApiKey: true }));
        }),
      // The renderer never sees the stored key, so the fake takes it as still working.
      apply: (method) =>
        Effect.gen(function* () {
          const connection = yield* Ref.get(store.connection);
          if (method === "api-key" && !connection.hasApiKey) return yield* new NoApiKeyException();
          return yield* putInUse(
            new Connection({ inUse: method, hasApiKey: connection.hasApiKey }),
          );
        }),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ConnectionRepository,
  ConnectionRepository.of({
    get: Effect.fail(failure()),
    checkClaudeCodeLogin: Effect.fail(failure()),
    saveApiKey: () => Effect.fail(failure()),
    apply: () => Effect.fail(failure()),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("The in-memory store is failing.") });
}
