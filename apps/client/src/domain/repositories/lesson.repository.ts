import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { LessonSummary } from "../entities/lesson-summary.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

/** The Dojo's lessons, as main reads them. */
export class LessonRepository extends Context.Service<
  LessonRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonSummary>, InfrastructureException>;
  }
>()("client/domain/repositories/LessonRepository") {}
