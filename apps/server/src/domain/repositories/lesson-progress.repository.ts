import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { LessonProgress } from "@/domain/entities/lesson-progress.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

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
    /**
     * Saves the progress `f` makes of the lesson's and gives `f`'s result, with no other write to
     * the Dojo's progress in between; none when the lesson has no progress.
     */
    readonly update: <A, E>(
      dojoId: DojoId,
      number: LessonNumber,
      f: (
        progress: LessonProgress,
      ) => Effect.Effect<{ readonly progress: LessonProgress; readonly result: A }, E>,
    ) => Effect.Effect<Option.Option<A>, E | InfrastructureException>;
    /** Replaces the lesson's progress, whatever its slug was. */
    readonly save: (
      dojoId: DojoId,
      progress: LessonProgress,
    ) => Effect.Effect<void, InfrastructureException>;
  }
>()("server/domain/repositories/LessonProgressRepository") {}
