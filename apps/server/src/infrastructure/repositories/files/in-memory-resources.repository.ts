import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref } from "effect";
import type { Resources } from "../../../domain/entities/resources.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ResourcesRepository } from "../../../domain/repositories/resources.repository";

export class InMemoryResourcesStore extends Context.Service<
  InMemoryResourcesStore,
  { readonly resources: Ref.Ref<ReadonlyMap<DojoId, Resources>> }
>()("server/infrastructure/repositories/files/InMemoryResourcesStore") {}

const storeLayer = Layer.effect(
  InMemoryResourcesStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, Resources>>(new Map()), (resources) =>
    InMemoryResourcesStore.of({ resources }),
  ),
);

export const layer = Layer.effect(
  ResourcesRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryResourcesStore;
    return ResourcesRepository.of({
      get: (dojoId) =>
        Effect.map(Ref.get(store.resources), (resources) =>
          Option.fromUndefinedOr(resources.get(dojoId)),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ResourcesRepository,
  ResourcesRepository.of({
    get: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory resources are failing.") }),
      ),
  }),
);
