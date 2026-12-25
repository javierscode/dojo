import * as Context from 'effect/Context'
import * as Effect from 'effect/Effect'
import * as Latch from 'effect/Latch'
import * as Layer from 'effect/Layer'
import * as Ref from 'effect/Ref'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import { Connection } from '@/domain/entities/connection.entity'
import type { Model } from '@/domain/entities/model.entity'
import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import { InvalidApiKeyException } from '@/domain/exceptions/invalid-api-key.exception'
import { NoApiKeyException } from '@/domain/exceptions/no-api-key.exception'
import { ConnectionRepository } from '@/domain/repositories/connection.repository'

/**
 * Main as the renderer sees it: the connection, the keys Anthropic would accept, the Claude Code on
 * this Mac and whether it has a login, and the models Claude offers.
 */
export class InMemoryConnectionStore extends Context.Service<
  InMemoryConnectionStore,
  {
    readonly connection: Ref.Ref<Connection>
    readonly workingApiKeys: Ref.Ref<ReadonlyArray<string>>
    readonly claudeCode: Ref.Ref<ClaudeCode>
    readonly claudeCodeLogin: Ref.Ref<boolean>
    /** Checks answer only while it is open, so a test can hold one in flight. */
    readonly answers: Latch.Latch
    readonly models: Ref.Ref<ReadonlyArray<Model>>
    /** How many of the next lists of models fail, as when main's Claude CLI does not start. */
    readonly failedModelLists: Ref.Ref<number>
  }
>()('client/infrastructure/repositories/connection/InMemoryConnectionStore') {}

const storeLayer = Layer.effect(
  InMemoryConnectionStore,
  Effect.gen(function* () {
    return InMemoryConnectionStore.of({
      connection: yield* Ref.make(new Connection({ inUse: null, hasApiKey: false })),
      workingApiKeys: yield* Ref.make<ReadonlyArray<string>>([]),
      claudeCode: yield* Ref.make(
        new ClaudeCode({ status: 'ready', installed: '2.1.100', required: '2.1.100' }),
      ),
      claudeCodeLogin: yield* Ref.make(false),
      answers: yield* Latch.make(true),
      models: yield* Ref.make<ReadonlyArray<Model>>([]),
      failedModelLists: yield* Ref.make(0),
    })
  }),
)

export const layer = Layer.effect(
  ConnectionRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryConnectionStore
    const putInUse = (connection: Connection) =>
      Ref.set(store.connection, connection).pipe(Effect.as(connection))
    const claudeCodeReady = Effect.gen(function* () {
      if (!(yield* Ref.get(store.claudeCode)).ready)
        return yield* new ClaudeCodeUnavailableException()
    })
    return ConnectionRepository.of({
      get: Ref.get(store.connection),
      claudeCode: Ref.get(store.claudeCode),
      listModels: Effect.gen(function* () {
        yield* claudeCodeReady
        const fails = yield* Ref.modify(store.failedModelLists, (left) =>
          left > 0 ? [true, left - 1] : [false, 0],
        )
        return yield* fails ? Effect.fail(failure()) : Ref.get(store.models)
      }),
      checkClaudeCodeLogin: Latch.whenOpen(
        store.answers,
        Effect.andThen(claudeCodeReady, Ref.get(store.claudeCodeLogin)),
      ),
      saveApiKey: (input) =>
        Effect.gen(function* () {
          yield* store.answers.await
          const working = yield* Ref.get(store.workingApiKeys)
          if (!working.includes(input.key)) return yield* new InvalidApiKeyException()
          return yield* putInUse(new Connection({ inUse: 'api-key', hasApiKey: true }))
        }),
      // The renderer never sees the stored key, so the fake takes it as still working.
      apply: (method) =>
        Effect.gen(function* () {
          yield* store.answers.await
          const connection = yield* Ref.get(store.connection)
          if (method === 'api-key' && !connection.hasApiKey) return yield* new NoApiKeyException()
          return yield* putInUse(new Connection({ inUse: method, hasApiKey: connection.hasApiKey }))
        }),
    })
  }),
).pipe(Layer.provideMerge(storeLayer))

export const layerFailing = Layer.succeed(
  ConnectionRepository,
  ConnectionRepository.of({
    get: Effect.fail(failure()),
    claudeCode: Effect.fail(failure()),
    listModels: Effect.fail(failure()),
    checkClaudeCodeLogin: Effect.fail(failure()),
    saveApiKey: () => Effect.fail(failure()),
    apply: () => Effect.fail(failure()),
  }),
)

function failure(): InfrastructureException {
  return new InfrastructureException({ cause: new Error('The in-memory store is failing.') })
}
