import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { Dojo } from "@/domain/entities/dojo.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

export class DojoRepository extends Context.Service<
  DojoRepository,
  {
    readonly list: Effect.Effect<ReadonlyArray<Dojo>, InfrastructureException>;
    readonly get: (id: DojoId) => Effect.Effect<Option.Option<Dojo>, InfrastructureException>;
    /** Creates the Dojo's folder the first time. */
    readonly save: (dojo: Dojo) => Effect.Effect<void, InfrastructureException>;
    /**
     * Saves `f` of the stored Dojo, one change at a time per Dojo, so no change is lost to another;
     * none when the Dojo is not stored.
     */
    readonly update: (
      id: DojoId,
      f: (dojo: Dojo) => Dojo,
    ) => Effect.Effect<Option.Option<Dojo>, InfrastructureException>;
    /** The Dojo's folder, where its tutor works. */
    readonly folder: (id: DojoId) => string;
  }
>()("server/domain/repositories/DojoRepository") {}
