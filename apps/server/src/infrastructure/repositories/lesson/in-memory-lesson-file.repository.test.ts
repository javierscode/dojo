import { Ref } from "effect";
import { InMemoryLessonFileStore, layer } from "./in-memory-lesson-file.repository";
import { lessonFileRepositoryConformance } from "./lesson-file.repository.conformance";

lessonFileRepositoryConformance(layer, (dojoId, lesson) =>
  InMemoryLessonFileStore.use((store) =>
    Ref.update(store.lessons, (all) =>
      new Map(all).set(dojoId, [...(all.get(dojoId) ?? []), lesson]),
    ),
  ),
);
