import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { LessonProgress } from "../entities/lesson-progress.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

/** The Dojo's `.dojo/lessons/`, which only the app writes. */
export class LessonProgressRepository extends Context.Service<
  LessonProgressRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonProgress>, InfrastructureException>;
    readonly get: (
      dojoId: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Option.Option<LessonProgress>, InfrastructureException>;
    /** Replaces the lesson's progress, whatever its slug was. */
    readonly save: (
      dojoId: DojoId,
      progress: LessonProgress,
    ) => Effect.Effect<void, InfrastructureException>;
  }
>()("server/domain/repositories/LessonProgressRepository") {}
