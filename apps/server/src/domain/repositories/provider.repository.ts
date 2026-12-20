import { Context, type Effect } from "effect";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";
import type { ConnectionCheck } from "../value-objects/connection-check.vo";
import type { Credentials } from "../value-objects/credentials.vo";

export class ProviderRepository extends Context.Service<
  ProviderRepository,
  {
    readonly checkConnection: (
      credentials: Credentials,
    ) => Effect.Effect<ConnectionCheck, InfrastructureException>;
  }
>()("server/domain/repositories/ProviderRepository") {}
