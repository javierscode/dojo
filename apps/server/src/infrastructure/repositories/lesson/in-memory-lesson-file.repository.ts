import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref } from "effect";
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
    const list = (dojoId: DojoId) =>
      Effect.map(Ref.get(store.lessons), (lessons) =>
        [...(lessons.get(dojoId) ?? [])].sort((a, b) => a.number - b.number),
      );
    return LessonFileRepository.of({
      list,
      get: (dojoId, fileName) =>
        Effect.map(list(dojoId), (lessons) =>
          Option.fromUndefinedOr(lessons.find((lesson) => lesson.fileName === fileName)),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  LessonFileRepository,
  LessonFileRepository.of({
    list: () => Effect.fail(failure()),
    get: () => Effect.fail(failure()),
  }),
);

function failure() {
  return new InfrastructureException({ cause: new Error("The in-memory lessons are failing.") });
}
