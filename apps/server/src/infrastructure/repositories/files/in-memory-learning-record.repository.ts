import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref } from "effect";
import type { LearningRecord } from "../../../domain/entities/learning-record.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { LearningRecordRepository } from "../../../domain/repositories/learning-record.repository";

export class InMemoryLearningRecordStore extends Context.Service<
  InMemoryLearningRecordStore,
  { readonly records: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<LearningRecord>>> }
>()("server/infrastructure/repositories/files/InMemoryLearningRecordStore") {}

const storeLayer = Layer.effect(
  InMemoryLearningRecordStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, ReadonlyArray<LearningRecord>>>(new Map()), (records) =>
    InMemoryLearningRecordStore.of({ records }),
  ),
);

export const layer = Layer.effect(
  LearningRecordRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryLearningRecordStore;
    const list = (dojoId: DojoId) =>
      Effect.map(Ref.get(store.records), (records) =>
        [...(records.get(dojoId) ?? [])].sort((a, b) => a.number - b.number),
      );
    return LearningRecordRepository.of({
      list,
      get: (dojoId, number) =>
        Effect.map(list(dojoId), (records) =>
          Option.fromUndefinedOr(records.find((record) => record.number === number)),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  LearningRecordRepository,
  LearningRecordRepository.of({
    list: () => Effect.fail(failure()),
    get: () => Effect.fail(failure()),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({
    cause: new Error("The in-memory learning records are failing."),
  });
}
