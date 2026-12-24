import type { DojoId } from "@dojo/api-schema";
import { Context, type Effect, type Option } from "effect";
import type { LessonFile } from "@/domain/entities/lesson-file.entity";
import type { InfrastructureException } from "@/domain/exceptions/infrastructure.exception";

/** The Dojo's `lessons/`, which only the tutor writes. */
export class LessonFileRepository extends Context.Service<
  LessonFileRepository,
  {
    /** By number, lowest first. */
    readonly list: (
      dojoId: DojoId,
    ) => Effect.Effect<ReadonlyArray<LessonFile>, InfrastructureException>;
    /** The file `list` gives with that name, such as `0001-ownership.md`. */
    readonly get: (
      dojoId: DojoId,
      fileName: string,
    ) => Effect.Effect<Option.Option<LessonFile>, InfrastructureException>;
  }
>()("server/domain/repositories/LessonFileRepository") {}
