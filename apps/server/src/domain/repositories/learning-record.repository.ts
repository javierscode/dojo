import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { LearningRecord } from "@/domain/entities/learning-record.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The Dojo's `learning-records/`, which only the tutor writes. */
export class LearningRecordRepository extends Context.Service<
  LearningRecordRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LearningRecord>, InfrastructureException>;
    readonly get: (
      dojoId: DojoId,
      number: number,
    ) => Effect.Effect<Option.Option<LearningRecord>, InfrastructureException>;
  }
>()("server/domain/repositories/LearningRecordRepository") {}
