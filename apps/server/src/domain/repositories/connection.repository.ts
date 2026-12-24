import { Context, type Effect } from "effect";
import type { Connection } from "@/domain/entities/connection.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

export class ConnectionRepository extends Context.Service<
  ConnectionRepository,
  {
    readonly get: Effect.Effect<Connection, InfrastructureException>;
    readonly save: (connection: Connection) => Effect.Effect<void, InfrastructureException>;
  }
>()("server/domain/repositories/ConnectionRepository") {}
