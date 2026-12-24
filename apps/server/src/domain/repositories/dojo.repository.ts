import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { Dojo } from "../entities/dojo.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

export class DojoRepository extends Context.Service<
  DojoRepository,
  {
    readonly list: Effect.Effect<ReadonlyArray<Dojo>, InfrastructureException>;
    readonly get: (id: DojoId) => Effect.Effect<Option.Option<Dojo>, InfrastructureException>;
    /** Creates the Dojo's folder the first time. */
    readonly save: (dojo: Dojo) => Effect.Effect<void, InfrastructureException>;
    /** The Dojo's folder, where its tutor works. */
    readonly folder: (id: DojoId) => string;
  }
>()("server/domain/repositories/DojoRepository") {}
