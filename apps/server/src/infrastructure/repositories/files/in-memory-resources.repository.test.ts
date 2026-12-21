import { Ref } from "effect";
import { InMemoryResourcesStore, layer } from "./in-memory-resources.repository";
import { resourcesRepositoryConformance } from "./resources.repository.conformance";

resourcesRepositoryConformance(layer, (dojoId, resources) =>
  InMemoryResourcesStore.use((store) =>
    Ref.update(store.resources, (all) => new Map(all).set(dojoId, resources)),
  ),
);
