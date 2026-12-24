import { Ref } from "effect";
import { InMemoryMissionStore, layer } from "./in-memory-mission.repository";
import { missionRepositoryConformance } from "./mission.repository.conformance";

missionRepositoryConformance(layer, (dojoId, mission) =>
  InMemoryMissionStore.use((store) =>
    Ref.update(store.missions, (missions) => new Map(missions).set(dojoId, mission)),
  ),
);
