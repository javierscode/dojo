import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import type { LessonFile } from "../../../domain/entities/lesson-file.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { LessonFileRepository } from "../../../domain/repositories/lesson-file.repository";

export class InMemoryLessonFileStore extends Context.Service<
  InMemoryLessonFileStore,
  { readonly lessons: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonFile>>> }
>()("server/infrastructure/repositories/lesson/InMemoryLessonFileStore") {}

const storeLayer = Layer.effect(
  InMemoryLessonFileStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonFile>>>(new Map()), (lessons) =>
    InMemoryLessonFileStore.of({ lessons }),
  ),
);

export const layer = Layer.effect(
  LessonFileRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonFileStore;
    return LessonFileRepository.of({
      list: (dojoId) =>
        Effect.map(Ref.get(store.lessons), (lessons) =>
          [...(lessons.get(dojoId) ?? [])].sort((a, b) => a.number - b.number),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  LessonFileRepository,
  LessonFileRepository.of({
    list: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory lessons are failing.") }),
      ),
  }),
);
