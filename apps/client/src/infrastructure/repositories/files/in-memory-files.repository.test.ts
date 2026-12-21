import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { filesRepositoryConformance, type MainState } from "./files.repository.conformance";
import { InMemoryFilesStore, layer } from "./in-memory-files.repository";

filesRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryFilesStore.use((store) => Ref.set(store.missions, main.missions)),
  ).pipe(Layer.provideMerge(layer)),
);
