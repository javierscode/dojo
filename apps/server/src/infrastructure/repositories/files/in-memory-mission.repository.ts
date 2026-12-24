import type { DojoId } from "@dojo/api-schema";
import { Context, Effect, Layer, Option, Ref } from "effect";
import type { Mission } from "../../../domain/entities/mission.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { MissionRepository } from "../../../domain/repositories/mission.repository";

export class InMemoryMissionStore extends Context.Service<
  InMemoryMissionStore,
  { readonly missions: Ref.Ref<ReadonlyMap<DojoId, Mission>> }
>()("server/infrastructure/repositories/files/InMemoryMissionStore") {}

const storeLayer = Layer.effect(
  InMemoryMissionStore,
  Effect.map(Ref.make<ReadonlyMap<DojoId, Mission>>(new Map()), (missions) =>
    InMemoryMissionStore.of({ missions }),
  ),
);

export const layer = Layer.effect(
  MissionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryMissionStore;
    return MissionRepository.of({
      get: (dojoId) =>
        Effect.map(Ref.get(store.missions), (missions) =>
          Option.fromUndefinedOr(missions.get(dojoId)),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  MissionRepository,
  MissionRepository.of({
    get: () =>
      Effect.fail(
        new InfrastructureException({ cause: new Error("The in-memory missions are failing.") }),
      ),
  }),
);
