import { WebUrl } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import * as Schema from "effect/Schema";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ExternalLinkRepository } from "../../../domain/repositories/external-link.repository";

/** Every URL main opened in the system browser, oldest first. */
export class InMemoryExternalLinkStore extends Context.Service<
  InMemoryExternalLinkStore,
  { readonly opened: Ref.Ref<ReadonlyArray<string>> }
>()("client/infrastructure/repositories/external-link/InMemoryExternalLinkStore") {}

const storeLayer = Layer.effect(
  InMemoryExternalLinkStore,
  Effect.map(Ref.make<ReadonlyArray<string>>([]), (opened) =>
    InMemoryExternalLinkStore.of({ opened }),
  ),
);

export const layer = Layer.effect(
  ExternalLinkRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryExternalLinkStore;
    return ExternalLinkRepository.of({
      // Main refuses anything but a web URL, as a request it cannot take.
      open: (url) =>
        isWebUrl(url)
          ? Ref.update(store.opened, (opened) => [...opened, url])
          : Effect.fail(
              new InfrastructureException({ cause: new Error(`Main refuses to open ${url}`) }),
            ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

const isWebUrl = Schema.is(WebUrl);
