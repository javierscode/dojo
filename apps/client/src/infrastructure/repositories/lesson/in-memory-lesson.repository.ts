import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";

/** Each Dojo's lessons as main lists them; a Dojo absent from the map has none. */
export class InMemoryLessonStore extends Context.Service<
  InMemoryLessonStore,
  { readonly lessons: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>> }
>()("client/infrastructure/repositories/lesson/InMemoryLessonStore") {}

const storeLayer = Layer.effect(
  InMemoryLessonStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>(new Map()), (lessons) =>
    InMemoryLessonStore.of({ lessons }),
  ),
);

export const layer = Layer.effect(
  LessonRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonStore;
    return LessonRepository.of({
      list: (dojoId) => Effect.map(Ref.get(store.lessons), (lessons) => lessons.get(dojoId) ?? []),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
