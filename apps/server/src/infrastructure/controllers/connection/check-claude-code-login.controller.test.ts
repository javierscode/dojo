import { ApiKey } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { Effect, Layer, Option, Redacted, Ref } from 'effect'

import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'

import { checkClaudeCodeLoginController } from './check-claude-code-login.controller'

describe('checkClaudeCodeLoginController', () => {
  describe('given a Claude Code login on this Mac', () => {
    it.effect('should find it', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.answers['claude-code'], 'passed')

        // When
        const response = yield* checkClaudeCodeLoginController({})

        // Then
        expect(response).toEqual({ status: 200, body: { found: true } })
        expect(yield* Ref.get(provider.checks)).toEqual([{ method: 'claude-code' }])
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given no Claude Code login on this Mac', () => {
    it.effect('should report none, changing nothing', () =>
      Effect.gen(function* () {
        // Given
        const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore
        yield* Ref.set(
          connections.connection,
          new Connection({
            inUse: Option.some('api-key'),
            apiKey: Option.some(Redacted.make(ApiKey.make('sk-ant-good'))),
          }),
        )
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.answers['claude-code'], 'no-login')

        // When
        const response = yield* checkClaudeCodeLoginController({})

        // Then
        const connection = yield* Ref.get(connections.connection)
        expect(response).toEqual({ status: 200, body: { found: false } })
        expect({
          inUse: connection.inUse,
          apiKey: Option.map(connection.apiKey, Redacted.value),
        }).toEqual({ inUse: Option.some('api-key'), apiKey: Option.some('sk-ant-good') })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given no Claude Code on this Mac', () => {
    it.effect('should fail for want of it, without looking for a login', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())

        // When
        const response = yield* checkClaudeCodeLoginController({})

        // Then
        expect({ response, checks: yield* Ref.get(provider.checks) }).toEqual({
          response: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          checks: [],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given the probe cannot run', () => {
    it.effect('should fail to check', () =>
      Effect.gen(function* () {
        // Given
        // the provider fails every check

        // When
        const response = yield* checkClaudeCodeLoginController({})

        // Then
        expect(response).toEqual({ status: 500, body: { _tag: 'InternalError' } })
      }).pipe(Effect.provide(InMemoryProviderRepository.layerFailing)),
    )
  })
})

function fakes() {
  return Layer.mergeAll(InMemoryConnectionRepository.layer, InMemoryProviderRepository.layer)
}
