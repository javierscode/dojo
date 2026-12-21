import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { InMemoryLessonStore, layer } from "./in-memory-lesson.repository";
import { lessonRepositoryConformance, type MainState } from "./lesson.repository.conformance";

lessonRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryLessonStore.use((store) => Ref.set(store.lessons, main.lessons ?? new Map())),
  ).pipe(Layer.provideMerge(layer)),
);
