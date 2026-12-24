import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { dojoRepositoryConformance, type MainState } from "./dojo.repository.conformance";
import { InMemoryDojoStore, layer } from "./in-memory-dojo.repository";

dojoRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(InMemoryDojoStore.use((store) => Ref.set(store.dojos, main.dojos))).pipe(
    Layer.provideMerge(layer),
  ),
);
