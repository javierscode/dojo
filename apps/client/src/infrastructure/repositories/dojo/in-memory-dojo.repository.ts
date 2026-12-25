import { DojoId } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import * as Deferred from 'effect/Deferred'
import * as Effect from 'effect/Effect'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import { Dojo } from '@/domain/entities/dojo.entity'
import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { DojoRepository, type SetModelAndEffortInput } from '@/domain/repositories/dojo.repository'

/** Main's Dojos as the renderer sees them, newest first, and each choice of model and effort sent. */
export class InMemoryDojoStore extends Context.Service<
  InMemoryDojoStore,
  {
    readonly dojos: Ref.Ref<ReadonlyArray<Dojo>>
    readonly choices: Ref.Ref<ReadonlyArray<SetModelAndEffortInput>>
    /**
     * While set, a list answers with the Dojos as they were when it was asked, once this completes:
     * a slow answer that main wrote before later changes.
     */
    readonly listGate: Ref.Ref<Deferred.Deferred<void> | null>
    /** While set, no Claude Code on this Mac can run a tutor. */
    readonly claudeCodeUnavailable: Ref.Ref<boolean>
  }
>()('client/infrastructure/repositories/dojo/InMemoryDojoStore') {}

const storeLayer = Layer.effect(
  InMemoryDojoStore,
  Effect.gen(function* () {
    return InMemoryDojoStore.of({
      dojos: yield* Ref.make<ReadonlyArray<Dojo>>([]),
      choices: yield* Ref.make<ReadonlyArray<SetModelAndEffortInput>>([]),
      listGate: yield* Ref.make<Deferred.Deferred<void> | null>(null),
      claudeCodeUnavailable: yield* Ref.make(false),
    })
  }),
)

export const layer = Layer.effect(
  DojoRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryDojoStore
    const claudeCodeReady = Effect.gen(function* () {
      if (yield* Ref.get(store.claudeCodeUnavailable))
        return yield* new ClaudeCodeUnavailableException()
    })
    return DojoRepository.of({
      list: Effect.gen(function* () {
        const dojos = yield* Ref.get(store.dojos)
        const gate = yield* Ref.get(store.listGate)
        if (gate !== null) yield* Deferred.await(gate)
        return dojos
      }),
      create: (input) =>
        Effect.gen(function* () {
          yield* claudeCodeReady
          const dojo = new Dojo({
            id: DojoId.make(crypto.randomUUID()),
            name: input.topic,
            phase: 'planning',
            turn: 'tutor',
            model: input.model,
            effort: input.effort,
          })
          yield* Ref.update(store.dojos, (dojos) => [dojo, ...dojos])
          return dojo
        }),
      setModelAndEffort: (input) =>
        Effect.gen(function* () {
          yield* claudeCodeReady
          const { dojoId, ...choice } = input
          yield* Ref.update(store.choices, (choices) => [...choices, input])
          yield* Ref.update(store.dojos, (dojos) =>
            dojos.map((dojo) => (dojo.id === dojoId ? new Dojo({ ...dojo, ...choice }) : dojo)),
          )
          return choice
        }),
      // Main stops the tutor's turn as it archives.
      archive: (id) =>
        Ref.update(store.dojos, (dojos) =>
          dojos.map((dojo) =>
            dojo.id === id ? new Dojo({ ...dojo, turn: 'learner', archived: true }) : dojo,
          ),
        ),
      restore: (id) =>
        Ref.update(store.dojos, (dojos) =>
          dojos.map((dojo) => (dojo.id === id ? new Dojo({ ...dojo, archived: false }) : dojo)),
        ),
    })
  }),
).pipe(Layer.provideMerge(storeLayer))

export const layerFailing = Layer.succeed(
  DojoRepository,
  DojoRepository.of({
    list: Effect.fail(failure()),
    create: () => Effect.fail(failure()),
    setModelAndEffort: () => Effect.fail(failure()),
    archive: () => Effect.fail(failure()),
    restore: () => Effect.fail(failure()),
  }),
)

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error('The in-memory store is failing.') })
}
