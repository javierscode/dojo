import type { WebUrl } from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

/** Every URL opened in the system browser, oldest first. */
export class InMemoryExternalLinkStore extends Context.Service<
  InMemoryExternalLinkStore,
  { readonly opened: Ref.Ref<ReadonlyArray<WebUrl>> }
>()("server/infrastructure/repositories/external-link/InMemoryExternalLinkStore") {}

const storeLayer = Layer.effect(
  InMemoryExternalLinkStore,
  Effect.map(Ref.make<ReadonlyArray<WebUrl>>([]), (opened) =>
    InMemoryExternalLinkStore.of({ opened }),
  ),
);

export const layer = Layer.effect(
  ExternalLinkRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryExternalLinkStore;
    return ExternalLinkRepository.of({
      open: (url) => Ref.update(store.opened, (opened) => [...opened, url]),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ExternalLinkRepository,
  ExternalLinkRepository.of({
    open: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory browser is failing.") }),
      ),
  }),
);
