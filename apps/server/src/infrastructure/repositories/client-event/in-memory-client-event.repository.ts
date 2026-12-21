import type * as Api from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Stream, SubscriptionRef } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ClientEventRepository } from "../../../domain/repositories/client-event.repository";

export type PublishedEvent = { readonly topic: Api.Topic; readonly event: unknown };

export class InMemoryClientEventStore extends Context.Service<
  InMemoryClientEventStore,
  { readonly published: SubscriptionRef.SubscriptionRef<ReadonlyArray<PublishedEvent>> }
>()("server/infrastructure/repositories/client-event/InMemoryClientEventStore") {}

const storeLayer = Layer.effect(
  InMemoryClientEventStore,
  Effect.map(SubscriptionRef.make<ReadonlyArray<PublishedEvent>>([]), (published) =>
    InMemoryClientEventStore.of({ published }),
  ),
);

export const layer = Layer.effect(
  ClientEventRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryClientEventStore;
    return ClientEventRepository.of({
      publish: (topic, event) =>
        SubscriptionRef.update(store.published, (all) => [...all, { topic, event }]),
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

/**
 * Waits until at least `count` events were published, and gives them all. Events published from a
 * fiber of their own land whenever it runs, and the test clock never moves, so this waits on each
 * change rather than on time.
 */
export const awaitPublished = Effect.fn("awaitPublished")(function* (count: number) {
  const store = yield* InMemoryClientEventStore;
  const reached = yield* SubscriptionRef.changes(store.published).pipe(
    Stream.filter((all) => all.length >= count),
    Stream.runHead,
  );
  return Option.getOrElse(reached, (): ReadonlyArray<PublishedEvent> => []);
});
