import { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { Dojo } from "../../../domain/entities/dojo.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";

/** Main's Dojos as the renderer sees them, newest first. */
export class InMemoryDojoStore extends Context.Service<
  InMemoryDojoStore,
  { readonly dojos: Ref.Ref<ReadonlyArray<Dojo>> }
>()("client/infrastructure/repositories/dojo/InMemoryDojoStore") {}

const storeLayer = Layer.effect(
  InMemoryDojoStore,
  Effect.map(Ref.make<ReadonlyArray<Dojo>>([]), (dojos) => InMemoryDojoStore.of({ dojos })),
);

export const layer = Layer.effect(
  DojoRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryDojoStore;
    return DojoRepository.of({
      list: Ref.get(store.dojos),
      create: (input) => {
        const dojo = new Dojo({
          id: DojoId.make(crypto.randomUUID()),
          name: input.topic,
          phase: "planning",
          turn: "tutor",
        });
        return Ref.update(store.dojos, (dojos) => [dojo, ...dojos]).pipe(Effect.as(dojo));
      },
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  DojoRepository,
  DojoRepository.of({
    list: Effect.fail(failure()),
    create: () => Effect.fail(failure()),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("The in-memory store is failing.") });
}
