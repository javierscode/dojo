import type { DojoId } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { Mission } from "../../../domain/entities/mission.entity";
import { FilesRepository } from "../../../domain/repositories/files.repository";

/** Each Dojo's files as main reads them; a Dojo absent here has no mission yet. */
export class InMemoryFilesStore extends Context.Service<
  InMemoryFilesStore,
  { readonly missions: Ref.Ref<ReadonlyMap<DojoId, Mission>> }
>()("client/infrastructure/repositories/files/InMemoryFilesStore") {}

const storeLayer = Layer.effect(
  InMemoryFilesStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, Mission>>(new Map()), (missions) =>
    InMemoryFilesStore.of({ missions }),
  ),
);

export const layer = Layer.effect(
  FilesRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryFilesStore;
    return FilesRepository.of({
      mission: (dojoId) =>
        Effect.map(
          Ref.get(store.missions),
          (missions): Mission => missions.get(dojoId) ?? { kind: "missing" },
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));
