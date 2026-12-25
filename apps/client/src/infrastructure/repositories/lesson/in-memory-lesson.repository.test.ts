import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import { InMemoryLessonStore, layer } from './in-memory-lesson.repository'
import { lessonRepositoryConformance, type MainState } from './lesson.repository.conformance'

lessonRepositoryConformance((main: MainState) =>
  Layer.effectDiscard(
    InMemoryLessonStore.use((store) =>
      Effect.all([
        Ref.set(store.lessons, main.lessons ?? new Map()),
        Ref.set(store.published, main.published ?? new Map()),
        Ref.set(store.quizKeys, main.quizKeys ?? new Map()),
        Ref.set(store.solutions, main.solutions ?? new Map()),
        Ref.set(store.claudeCodeUnavailable, main.claudeCodeUnavailable ?? false),
      ]),
    ),
  ).pipe(Layer.provideMerge(layer)),
)
