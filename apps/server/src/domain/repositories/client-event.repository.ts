import type * as Api from "@dojo/api-schema";
import { Context, type Effect } from "effect";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

export class ClientEventRepository extends Context.Service<
  ClientEventRepository,
  {
    readonly publish: (
      topic: Api.Topic,
      event: unknown,
    ) => Effect.Effect<void, InfrastructureException>;
  }
>()("server/domain/repositories/ClientEventRepository") {}
