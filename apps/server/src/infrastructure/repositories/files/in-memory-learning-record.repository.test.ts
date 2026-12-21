import { Ref } from "effect";
import { InMemoryLearningRecordStore, layer } from "./in-memory-learning-record.repository";
import { learningRecordRepositoryConformance } from "./learning-record.repository.conformance";

learningRecordRepositoryConformance(layer, (dojoId, record) =>
  InMemoryLearningRecordStore.use((store) =>
    Ref.update(store.records, (all) =>
      new Map(all).set(dojoId, [...(all.get(dojoId) ?? []), record]),
    ),
  ),
);
