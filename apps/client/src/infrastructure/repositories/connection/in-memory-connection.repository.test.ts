import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { Connection } from "../../../domain/entities/connection.entity";
import { connectionRepositoryConformance } from "./connection.repository.conformance";
import { InMemoryConnectionStore, layer } from "./in-memory-connection.repository";

connectionRepositoryConformance((connection: Connection) =>
  Layer.effectDiscard(
    InMemoryConnectionStore.use((store) => Ref.set(store.connection, connection)),
  ).pipe(Layer.provideMerge(layer)),
);
