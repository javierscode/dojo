import { Context, Effect, Layer, Ref } from "effect";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export class InMemoryConnectionStore extends Context.Service<
  InMemoryConnectionStore,
  { readonly connection: Ref.Ref<Connection> }
>()("server/infrastructure/repositories/connection/InMemoryConnectionStore") {}

const storeLayer = Layer.effect(
  InMemoryConnectionStore,
  Effect.map(Ref.make(Connection.empty()), (connection) =>
    InMemoryConnectionStore.of({ connection }),
  ),
);

export const layer = Layer.effect(
  ConnectionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryConnectionStore;
    return ConnectionRepository.of({
      get: Ref.get(store.connection),
      save: (connection) => Ref.set(store.connection, connection),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ConnectionRepository,
  ConnectionRepository.of({
    get: Effect.fail(failure()),
    save: () => Effect.fail(failure()),
  }),
);

// A connection.json that cannot be read: reads fail, and a save replaces it.
export const layerUnreadable = Layer.effect(
  ConnectionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryConnectionStore;
    return ConnectionRepository.of({
      get: Effect.fail(failure()),
      save: (connection) => Ref.set(store.connection, connection),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("The in-memory store is failing.") });
}
