import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import { dojoRepositoryConformance, type MainState } from './dojo.repository.conformance'
import { InMemoryDojoStore, layer } from './in-memory-dojo.repository'

dojoRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryDojoStore.use((store) =>
      Effect.all([
        Ref.set(store.dojos, main.dojos),
        Ref.set(store.claudeCodeUnavailable, main.claudeCodeUnavailable ?? false),
      ]),
    ),
  ).pipe(Layer.provideMerge(layer)),
)
