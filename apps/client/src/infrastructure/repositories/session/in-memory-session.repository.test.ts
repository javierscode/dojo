import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import { InMemorySessionStore, layer } from './in-memory-session.repository'
import { type MainState, sessionRepositoryConformance } from './session.repository.conformance'

sessionRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemorySessionStore.use((store) =>
      Effect.all([
        Ref.set(store.transcripts, main.transcripts),
        Ref.set(store.sessions, main.sessions ?? new Map()),
        Ref.set(store.claudeCodeUnavailable, main.claudeCodeUnavailable ?? false),
      ]),
    ),
  ).pipe(Layer.provideMerge(layer)),
)
