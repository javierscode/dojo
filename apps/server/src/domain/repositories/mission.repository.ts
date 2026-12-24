import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { Mission } from "@/domain/entities/mission.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The Dojo's `MISSION.md`, which only the tutor writes. */
export class MissionRepository extends Context.Service<
  MissionRepository,
  {
    readonly get: (
      dojoId: DojoId,
    ) => Effect.Effect<Option.Option<Mission>, InfrastructureException>;
  }
>()("server/domain/repositories/MissionRepository") {}
