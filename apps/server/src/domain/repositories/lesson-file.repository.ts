import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { LessonFile } from "../entities/lesson-file.entity";
import type { InfrastructureException } from "../exceptions/infrastructure.exception";

/** The Dojo's `lessons/`, which only the tutor writes. */
export class LessonFileRepository extends Context.Service<
  LessonFileRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonFile>, InfrastructureException>;
    /** The first file `list` gives with that number. */
    readonly get: (
      dojoId: DojoId,
      number: LessonNumber,
    ) => Effect.Effect<Option.Option<LessonFile>, InfrastructureException>;
  }
>()("server/domain/repositories/LessonFileRepository") {}
