import { Ref } from "effect";
import { InMemoryReferenceStore, layer } from "./in-memory-reference.repository";
import { referenceRepositoryConformance } from "./reference.repository.conformance";

referenceRepositoryConformance(layer, (dojoId, reference) =>
  InMemoryReferenceStore.use((store) =>
    Ref.update(store.references, (all) =>
      new Map(all).set(dojoId, [...(all.get(dojoId) ?? []), reference]),
    ),
  ),
);
