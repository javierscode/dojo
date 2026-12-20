import type { ConnectionMethod } from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ProviderRepository } from "../../../domain/repositories/provider.repository";
import type { ConnectionCheck } from "../../../domain/value-objects/connection-check.vo";
import type { Credentials } from "../../../domain/value-objects/credentials.vo";

export class InMemoryProviderStore extends Context.Service<
  InMemoryProviderStore,
  {
    readonly checks: Ref.Ref<ReadonlyArray<Credentials>>;
    readonly answers: Readonly<Record<ConnectionMethod, Ref.Ref<ConnectionCheck>>>;
  }
>()("server/infrastructure/repositories/provider/InMemoryProviderStore") {}

const storeLayer = Layer.effect(
  InMemoryProviderStore,
  Effect.gen(function* () {
    return InMemoryProviderStore.of({
      checks: yield* Ref.make<ReadonlyArray<Credentials>>([]),
      answers: {
        "api-key": yield* Ref.make<ConnectionCheck>("passed"),
        "claude-code": yield* Ref.make<ConnectionCheck>("passed"),
      },
    });
  }),
);

export const layer = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryProviderStore;
    return ProviderRepository.of({
      checkConnection: (credentials) =>
        Ref.update(store.checks, (checks) => [...checks, credentials]).pipe(
          Effect.andThen(Ref.get(store.answers[credentials.method])),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  ProviderRepository,
  ProviderRepository.of({
    checkConnection: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory provider is failing.") }),
      ),
  }),
);
