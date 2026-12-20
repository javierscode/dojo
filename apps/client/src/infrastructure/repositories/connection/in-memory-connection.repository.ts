import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Connection } from "../../../domain/entities/connection.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";

export class InMemoryConnectionStore extends Context.Service<
  InMemoryConnectionStore,
  { readonly connection: Ref.Ref<Connection> }
>()("client/infrastructure/repositories/connection/InMemoryConnectionStore") {}

const storeLayer = Layer.effect(
  InMemoryConnectionStore,
  Effect.map(Ref.make(new Connection({ inUse: null, hasApiKey: false })), (connection) =>
    InMemoryConnectionStore.of({ connection }),
  ),
);

export const layer = Layer.effect(
  ConnectionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryConnectionStore;
    return ConnectionRepository.of({ get: Ref.get(store.connection) });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ConnectionRepository,
  ConnectionRepository.of({
    get: Effect.fail(
      new InfrastructureException({ cause: new Error("The in-memory store is failing.") }),
    ),
  }),
);
