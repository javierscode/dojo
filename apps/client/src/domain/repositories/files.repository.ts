import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { Mission } from "../entities/mission.entity";
import type { Resources } from "../entities/resources.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

/** The files the tutor writes in a Dojo, as main reads them against their contracts. */
export class FilesRepository extends Context.Service<
  FilesRepository,
  {
    readonly mission: (dojoId: DojoId) => Effect.Effect<Mission, InfrastructureException>;
    readonly resources: (dojoId: DojoId) => Effect.Effect<Resources, InfrastructureException>;
  }
>()("client/domain/repositories/FilesRepository") {}
