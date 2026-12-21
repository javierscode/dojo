import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { filesRepositoryConformance, type MainState } from "./files.repository.conformance";
import { InMemoryFilesStore, layer } from "./in-memory-files.repository";

filesRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryFilesStore.use((store) =>
      Effect.all([
        Ref.set(store.missions, main.missions ?? new Map()),
        Ref.set(store.resources, main.resources ?? new Map()),
        Ref.set(store.learningRecords, main.learningRecords ?? new Map()),
        Ref.set(store.references, main.references ?? new Map()),
      ]),
    ),
  ).pipe(Layer.provideMerge(layer)),
);
