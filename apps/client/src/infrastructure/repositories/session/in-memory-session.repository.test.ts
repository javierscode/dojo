import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import { InMemorySessionStore, layer } from "./in-memory-session.repository";
import { type MainState, sessionRepositoryConformance } from "./session.repository.conformance";

sessionRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemorySessionStore.use((store) => Ref.set(store.transcripts, main.transcripts)),
  ).pipe(Layer.provideMerge(layer)),
);
