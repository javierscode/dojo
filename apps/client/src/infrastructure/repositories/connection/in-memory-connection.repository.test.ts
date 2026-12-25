import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import {
  type MainState,
  connectionRepositoryConformance,
} from './connection.repository.conformance'
import { InMemoryConnectionStore, layer } from './in-memory-connection.repository'

connectionRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryConnectionStore.use((store) =>
      Effect.all([
        Ref.set(store.connection, main.connection),
        Ref.set(store.workingApiKeys, main.workingApiKeys),
        Ref.set(store.claudeCode, main.claudeCode),
        Ref.set(store.claudeCodeLogin, main.claudeCodeLogin),
        Ref.set(store.models, main.models),
      ]),
    ),
  ).pipe(Layer.provideMerge(layer)),
)
