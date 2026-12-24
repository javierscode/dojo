import type * as Api from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import { ServerEventRepository } from "../../../domain/repositories/server-event.repository";

type Subscription = { readonly topic: Api.Topic; readonly onEvent: (event: unknown) => void };

// subscribe and its listeners are plain callbacks, so the store is a plain Set rather than a Ref.
export class InMemoryServerEventStore extends Context.Service<
  InMemoryServerEventStore,
  {
    readonly subscriptions: Set<Subscription>;
    readonly emit: (topic: Api.Topic, event: unknown) => void;
  }
>()("client/infrastructure/repositories/server-event/InMemoryServerEventStore") {}

const storeLayer = Layer.effect(
  InMemoryServerEventStore,
  Effect.sync(() => {
    const subscriptions = new Set<Subscription>();
    return InMemoryServerEventStore.of({
      subscriptions,
      emit: (topic, event) => {
        for (const subscription of subscriptions) {
          if (subscription.topic === topic) subscription.onEvent(event);
        }
      },
    });
  }),
);

export const layer = Layer.effect(
  ServerEventRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryServerEventStore;
    return ServerEventRepository.of({
      subscribe: (topic, onEvent) => {
        const subscription = { topic, onEvent };
        store.subscriptions.add(subscription);
        return () => {
          store.subscriptions.delete(subscription);
        };
      },
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
