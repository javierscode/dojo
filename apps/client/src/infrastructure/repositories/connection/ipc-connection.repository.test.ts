import type * as Api from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import * as Fiber from 'effect/Fiber'
import { TestClock } from 'effect/testing'

import { ConnectionRepository } from '@/domain/repositories/connection.repository'
import type { Invoke } from '@/infrastructure/ipc-transport'

import {
  type MainState,
  connectionRepositoryConformance,
} from './connection.repository.conformance'
import { layer } from './ipc-connection.repository'

connectionRepositoryConformance((main: MainState) => layer(stubMain(main)))

describe('IpcConnectionRepository', () => {
  describe('given main never answers', () => {
    it.effect('should fail to get the connection after 3 attempts', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(() => new Promise(() => {}))
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(connections.get))
        yield* TestClock.adjust('1 minute')
        const error = yield* Fiber.join(fiber)

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 3,
          error: 'InfrastructureException',
        })
      }),
    )
  })

  describe('given main answers with a body that breaks the DTO', () => {
    it.effect('should fail to get the connection, without retrying', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({ status: 200, body: { inUse: 'claude-ai' } }))
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(connections.get)

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: 'InfrastructureException',
        })
      }),
    )
  })

  describe('given main fails with an internal error', () => {
    it.effect('should fail to get the connection, without retrying', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 500,
          body: { _tag: 'InternalError' },
        }))
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(connections.get))
        yield* TestClock.adjust('1 minute')
        const error = yield* Fiber.join(fiber)

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: 'InfrastructureException',
        })
      }),
    )
  })

  describe('given main takes 20 s to look for the Claude Code login', () => {
    it.effect('should wait for its answer, without retrying', () =>
      Effect.gen(function* () {
        // Given
        let answer: (response: { status: number; body: unknown }) => void = () => {}
        const invoke = countingInvoke(() => new Promise((resolve) => (answer = resolve)))
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const fiber = yield* Effect.forkChild(connections.checkClaudeCodeLogin)
        yield* TestClock.adjust('20 seconds')
        answer({ status: 200, body: { found: true } })
        const found = yield* Fiber.join(fiber)

        // Then
        expect({ attempts: invoke.attempts(), found }).toEqual({ attempts: 1, found: true })
      }),
    )
  })

  describe('given main finds the stored key no longer works', () => {
    it.effect('should fail to put the API key in use', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 422,
          body: { _tag: 'InvalidApiKey' },
        }))
        const connections = yield* ConnectionRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(connections.apply('api-key'))

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: 'InvalidApiKeyException',
        })
      }),
    )
  })
})

// Main's side of the channels, answering with the API's DTOs.
function stubMain(main: MainState): Invoke {
  let connection: Api.ConnectionDto = {
    inUse: main.connection.inUse,
    hasApiKey: main.connection.hasApiKey,
  }
  const claudeCodeUnavailable = {
    status: 409,
    body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
  }
  return async (channel, body) => {
    switch (channel) {
      case 'connection.get':
        return { status: 200, body: connection }
      case 'connection.getClaudeCode': {
        const { status, installed, required } = main.claudeCode
        return { status: 200, body: { status, installed, required } satisfies Api.ClaudeCodeDto }
      }
      case 'connection.listModels':
        if (!main.claudeCode.ready) return claudeCodeUnavailable
        return {
          status: 200,
          body: main.models.map(({ id, name, description, efforts }): Api.ModelDto => ({
            id,
            name,
            description,
            efforts,
          })),
        }
      case 'connection.checkClaudeCodeLogin':
        if (!main.claudeCode.ready) return claudeCodeUnavailable
        return {
          status: 200,
          body: { found: main.claudeCodeLogin } satisfies Api.ClaudeCodeLoginDto,
        }
      case 'connection.saveApiKey': {
        const { key } = body as Api.SaveApiKeyRequestDto
        if (!main.workingApiKeys.includes(key))
          return {
            status: 422,
            body: { _tag: 'InvalidApiKey' } satisfies Api.InvalidApiKeyErrorDto,
          }
        connection = { inUse: 'api-key', hasApiKey: true }
        return { status: 200, body: connection }
      }
      case 'connection.use': {
        const { method } = body as Api.UseConnectionRequestDto
        if (method === 'api-key' && !connection.hasApiKey)
          return { status: 422, body: { _tag: 'NoApiKey' } satisfies Api.NoApiKeyErrorDto }
        connection = { ...connection, inUse: method }
        return { status: 200, body: connection }
      }
      default:
        return { status: 500, body: { _tag: 'InternalError' } satisfies Api.InternalErrorDto }
    }
  }
}

function countingInvoke(answer: Invoke): Invoke & { attempts: () => number } {
  let attempts = 0
  const invoke = (channel: Parameters<Invoke>[0], body: unknown) => {
    attempts += 1
    return answer(channel, body)
  }
  return Object.assign(invoke, { attempts: () => attempts })
}
