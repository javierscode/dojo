import type * as Api from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";

export type PublishedEvent = { readonly topic: Api.Topic; readonly event: unknown };

export class InMemoryClientEventStore extends Context.Service<
  InMemoryClientEventStore,
  { readonly published: Ref.Ref<ReadonlyArray<PublishedEvent>> }
>()("server/infrastructure/repositories/client-event/InMemoryClientEventStore") {}

const storeLayer = Layer.effect(
  InMemoryClientEventStore,
  Effect.map(Ref.make<ReadonlyArray<PublishedEvent>>([]), (published) =>
    InMemoryClientEventStore.of({ published }),
  ),
);

export const layer = Layer.effect(
  ClientEventRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryClientEventStore;
    return ClientEventRepository.of({
      publish: (topic, event) => Ref.update(store.published, (all) => [...all, { topic, event }]),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ClientEventRepository,
  ClientEventRepository.of({
    publish: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory renderer is failing.") }),
      ),
  }),
);
