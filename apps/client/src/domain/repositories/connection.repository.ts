import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { Connection } from "../entities/connection.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

export class ConnectionRepository extends Context.Service<
  ConnectionRepository,
  {
    readonly get: Effect.Effect<Connection, InfrastructureException>;
  }
>()("client/domain/repositories/ConnectionRepository") {}
