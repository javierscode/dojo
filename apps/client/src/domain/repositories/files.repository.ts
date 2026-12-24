import type { DojoId, ReferenceSlug } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { LearningRecord } from "@/domain/entities/learning-record.entity";
import type { Mission } from "@/domain/entities/mission.entity";
import type { Reference, ReferenceSummary } from "@/domain/entities/reference.entity";
import type { Resources } from "@/domain/entities/resources.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The files the tutor writes in a Dojo, as main reads them against their contracts. */
export class FilesRepository extends Context.Service<
  FilesRepository,
  {
    readonly mission: (dojoId: DojoId) => Effect.Effect<Mission, InfrastructureException>;
    readonly resources: (dojoId: DojoId) => Effect.Effect<Resources, InfrastructureException>;
    /** Newest first. */
    readonly learningRecords: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LearningRecord>, InfrastructureException>;
    readonly references: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<ReferenceSummary>, InfrastructureException>;
    readonly reference: (
      dojoId: DojoId,
      slug: ReferenceSlug,
    ) => Effect.Effect<Reference, InfrastructureException>;
  }
>()("client/domain/repositories/FilesRepository") {}
