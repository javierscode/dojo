import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { Resources } from "@/domain/entities/resources.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The Dojo's `RESOURCES.md`, which only the tutor writes. */
export class ResourcesRepository extends Context.Service<
  ResourcesRepository,
  {
    readonly get: (
      dojoId: DojoId,
    ) => Effect.Effect<Option.Option<Resources>, InfrastructureException>;
  }
>()("server/domain/repositories/ResourcesRepository") {}
