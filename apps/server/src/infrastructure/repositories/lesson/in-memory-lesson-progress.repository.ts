import type { DojoId, LessonNumber } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref, Semaphore } from "effect";
import type { LessonProgress } from "../../../domain/entities/lesson-progress.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";

export class InMemoryLessonProgressStore extends Context.Service<
  InMemoryLessonProgressStore,
  { readonly progress: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LessonProgress>>> }
>()("server/infrastructure/repositories/lesson/InMemoryLessonProgressStore") {}

const storeLayer = Layer.effect(
  InMemoryLessonProgressStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LessonProgress>>>(new Map()), (progress) =>
    InMemoryLessonProgressStore.of({ progress }),
  ),
);

export const layer = Layer.effect(
  LessonProgressRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLessonProgressStore;
    const lock = Semaphore.makeUnsafe(1);
    const list = (dojoId: DojoId) =>
      Effect.map(Ref.get(store.progress), (all) =>
        [...(all.get(dojoId) ?? [])].sort((a, b) => a.number - b.number),
      );
    const get = (dojoId: DojoId, number: LessonNumber) =>
      Effect.map(list(dojoId), (all) =>
        Option.fromUndefinedOr(all.find((progress) => progress.number === number)),
      );
    const save = (dojoId: DojoId, progress: LessonProgress) =>
      Ref.update(store.progress, (all) =>
        new Map(all).set(dojoId, [
          ...(all.get(dojoId) ?? []).filter((saved) => saved.number !== progress.number),
          progress,
        ]),
      );
    return LessonProgressRepository.of({
      list,
      get,
      update: (dojoId, number, f) =>
        get(dojoId, number).pipe(
          Effect.flatMap(
            Option.match({
              onNone: () => Effect.succeedNone,
              onSome: (stored) =>
                Effect.flatMap(f(stored), ({ progress, result }) =>
                  Effect.as(save(dojoId, progress), Option.some(result)),
                ),
            }),
          ),
          Semaphore.withPermit(lock),
        ),
      save: (dojoId, progress) => save(dojoId, progress).pipe(Semaphore.withPermit(lock)),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  LessonProgressRepository,
  LessonProgressRepository.of({
    list: () => Effect.fail(failure()),
    get: () => Effect.fail(failure()),
    update: () => Effect.fail(failure()),
    save: () => Effect.fail(failure()),
  }),
);

function failure() {
  return new InfrastructureException({ cause: new Error("The in-memory progress is failing.") });
}
