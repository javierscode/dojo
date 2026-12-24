import { join } from "node:path";
import { Context, Effect, Layer, Option, Ref } from "effect";
import type { Dojo } from "../../../domain/entities/dojo.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";

export class InMemoryDojoStore extends Context.Service<
  InMemoryDojoStore,
  {
    readonly dojos: Ref.Ref<ReadonlyArray<Dojo>>;
    /** Where the Dojo folders would be; nothing is written there. */
    readonly root: string;
  }
>()("server/infrastructure/repositories/dojo/InMemoryDojoStore") {}

const ROOT = "/in-memory/dojos";

const storeLayer = Layer.effect(
  InMemoryDojoStore,
  Effect.map(Ref.make<ReadonlyArray<Dojo>>([]), (dojos) =>
    InMemoryDojoStore.of({ dojos, root: ROOT }),
  ),
);

export const layer = Layer.effect(
  DojoRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryDojoStore;
    return DojoRepository.of({
      list: Ref.get(store.dojos),
      get: (id) =>
        Effect.map(Ref.get(store.dojos), (dojos) =>
          Option.fromUndefinedOr(dojos.find((dojo) => dojo.id === id)),
        ),
      save: (dojo) =>
        Ref.update(store.dojos, (dojos) =>
          dojos.some((stored) => stored.id === dojo.id)
            ? dojos.map((stored) => (stored.id === dojo.id ? dojo : stored))
            : [...dojos, dojo],
        ),
      // A Ref applies each change whole, so changes to one Dojo never interleave.
      update: (id, f) =>
        Ref.modify(store.dojos, (dojos) => {
          const stored = dojos.find((dojo) => dojo.id === id);
          if (stored === undefined) return [Option.none(), dojos];
          const updated = f(stored);
          return [Option.some(updated), dojos.map((dojo) => (dojo.id === id ? updated : dojo))];
        }),
      folder: (id) => join(store.root, id),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  DojoRepository,
  DojoRepository.of({
    list: Effect.fail(failure()),
    get: () => Effect.fail(failure()),
    save: () => Effect.fail(failure()),
    update: () => Effect.fail(failure()),
    folder: (id) => join(ROOT, id),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("The in-memory store is failing.") });
}
