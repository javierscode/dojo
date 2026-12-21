import type { DojoId, LessonNumber } from "@dojo/api-schema";
import * as Context from "effect/Context";
import type * as Effect from "effect/Effect";
import type { Lesson } from "../entities/lesson.entity";
import type { LessonSummary } from "../entities/lesson-summary.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";
import type { LessonNotFoundException } from "../exceptions/lesson-not-found.exception";

/** The Dojo's lessons, as main reads them. */
export class LessonRepository extends Context.Service<
  LessonRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonSummary>, InfrastructureException>;
    /** A published lesson. */
    readonly get: (
      dojoId: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Lesson, LessonNotFoundException | InfrastructureException>;
  }
>()("client/domain/repositories/LessonRepository") {}
