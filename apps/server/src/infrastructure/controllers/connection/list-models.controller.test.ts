import { ModelId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { Effect, Layer, Option, Ref } from 'effect'

import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import { ModelInfo } from '@/domain/entities/model-info.entity'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'

import { listModelsController } from './list-models.controller'

const SONNET = new ModelInfo({
  id: ModelId.make('sonnet'),
  name: 'Sonnet 5.5',
  description: 'Balanced',
  efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
})

const HAIKU = new ModelInfo({
  id: ModelId.make('haiku'),
  name: 'Haiku 5.5',
  description: 'Fastest',
  efforts: [],
})

describe('listModelsController', () => {
  describe('given a connection in use', () => {
    it.effect("should list the provider's models, in its order", () =>
      Effect.gen(function* () {
        // Given
        yield* connect()
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.models, [SONNET, HAIKU])

        // When
        const response = yield* listModelsController({})

        // Then
        expect(response).toEqual({
          status: 200,
          body: [
            {
              id: 'sonnet',
              name: 'Sonnet 5.5',
              description: 'Balanced',
              efforts: ['low', 'medium', 'high', 'xhigh', 'max'],
            },
            { id: 'haiku', name: 'Haiku 5.5', description: 'Fastest', efforts: [] },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given no connection in use', () => {
    it.effect('should fail to list the models', () =>
      Effect.gen(function* () {
        // Given
        // the connection store starts with nothing in use

        // When
        const response = yield* listModelsController({})

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: 'NoConnection' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a connection in use and no Claude Code on this Mac', () => {
    it.effect('should fail for want of it', () =>
      Effect.gen(function* () {
        // Given
        yield* connect()
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())

        // When
        const response = yield* listModelsController({})

        // Then
        expect(response).toEqual({ status: 409, body: { _tag: 'ClaudeCodeUnavailable' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given the provider fails', () => {
    it.effect('should fail to list the models', () =>
      Effect.gen(function* () {
        // Given
        yield* connect()

        // When
        const response = yield* listModelsController({})

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: 'InternalError' } })
      }).pipe(
        Effect.provide(
          Layer.mergeAll(
            InMemoryConnectionRepository.layer,
            InMemoryProviderRepository.layerFailing,
          ),
        ),
      ),
    )
  })
})

function fakes() {
  return Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryProviderRepository.layer)
}

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some('claude-code'), apiKey: Option.none() }),
  )
})
