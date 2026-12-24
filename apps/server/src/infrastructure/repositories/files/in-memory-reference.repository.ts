import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref } from "effect";
import type { Reference } from "../../../domain/entities/reference.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ReferenceRepository } from "../../../domain/repositories/reference.repository";

export class InMemoryReferenceStore extends Context.Service<
  InMemoryReferenceStore,
  { readonly references: Ref.Ref<ReadonlyMap<DojoId, ReadonlyArray<Reference>>> }
>()("server/infrastructure/repositories/files/InMemoryReferenceStore") {}

const storeLayer = Layer.effect(
  InMemoryReferenceStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, ReadonlyArray<Reference>>>(new Map()), (references) =>
    InMemoryReferenceStore.of({ references }),
  ),
);

export const layer = Layer.effect(
  ReferenceRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryReferenceStore;
    const list = (dojoId: DojoId) =>
      Effect.map(Ref.get(store.references), (references) =>
        [...(references.get(dojoId) ?? [])].sort((a, b) =>
          a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0,
        ),
      );
    return ReferenceRepository.of({
      list,
      get: (dojoId, slug) =>
        Effect.map(list(dojoId), (references) =>
          Option.fromUndefinedOr(references.find((reference) => reference.slug === slug)),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ReferenceRepository,
  ReferenceRepository.of({
    list: () => Effect.fail(failure()),
    get: () => Effect.fail(failure()),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("The in-memory references are failing.") });
}
