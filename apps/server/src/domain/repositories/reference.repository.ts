import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { Reference } from "@/domain/entities/reference.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The Dojo's `reference/`, which only the tutor writes. */
export class ReferenceRepository extends Context.Service<
  ReferenceRepository,
  {
    /** By slug. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<Reference>, InfrastructureException>;
    /** None for a slug that names no file directly in `reference/`. */
    readonly get: (
      dojoId: DojoId,
      slug: string,
    ) => Effect.Effect<Option.Option<Reference>, InfrastructureException>;
  }
>()("server/domain/repositories/ReferenceRepository") {}
