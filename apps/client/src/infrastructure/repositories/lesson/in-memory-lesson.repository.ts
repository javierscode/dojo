import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { Lesson } from "../../../domain/entities/lesson.entity";
import type { LessonSummary } from "../../../domain/entities/lesson-summary.entity";
import { LessonNotFoundException } from "../../../domain/exceptions/lesson-not-found.exception";
import { LessonRepository } from "../../../domain/repositories/lesson.repository";

/**
 * Each Dojo's lessons as main lists them, and its published lessons in full; a Dojo absent from
 * a map has none.
 */
export class InMemoryLessonStore extends Context.Service<
  InMemoryLessonStore,
  {
    readonly lessons: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>;
    readonly published: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>;
  }
>()("client/infrastructure/repositories/lesson/InMemoryLessonStore") {}

const storeLayer = Layer.effect(
  InMemoryLessonStore,
  Effect.all({
    lessons: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonSummary>>>(new Map()),
    published: Ref.make<ReadonlyMap<DojoId, ReadonlyArray<Lesson>>>(new Map()),
  }).pipe(Effect.map(InMemoryLessonStore.of)),
);

export const layer = Layer.effect(
  LessonRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonStore;
    return LessonRepository.of({
      list: (dojoId) => Effect.map(Ref.get(store.lessons), (lessons) => lessons.get(dojoId) ?? []),
      get: (dojoId, number) =>
        Effect.flatMap(Ref.get(store.published), (published) => {
          const lesson = published.get(dojoId)?.find((candidate) => candidate.number === number);
          return lesson === undefined
            ? Effect.fail(new LessonNotFoundException())
            : Effect.succeed(lesson);
        }),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
