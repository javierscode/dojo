import type * as Api from '@dojo/api-schema'
import { DojoId, DojoTopic, ModelId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import * as Fiber from 'effect/Fiber'
import { TestClock } from 'effect/testing'

import { DojoRepository } from '@/domain/repositories/dojo.repository'
import type { Invoke } from '@/infrastructure/ipc-transport'

import { dojoRepositoryConformance, type MainState } from './dojo.repository.conformance'
import { layer } from './ipc-dojo.repository'

dojoRepositoryConformance((main: MainState) => layer(stubMain(main)))

describe('IpcDojoRepository', () => {
  describe('given main never answers the list', () => {
    it.effect('should fail to list after 3 attempts', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(() => new Promise(() => {}))
        const dojos = yield* DojoRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const fiber = yield* Effect.forkChild(Effect.flip(dojos.list))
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

  describe('given main never answers a create', () => {
    it.effect('should fail to create once, so a slow create never makes two Dojos', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(() => new Promise(() => {}))
        const dojos = yield* DojoRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const fiber = yield* Effect.forkChild(
          Effect.flip(dojos.create({ topic: DojoTopic.make('Rust'), model: null, effort: null })),
        )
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

  describe('given main has no connection to start the tutor with', () => {
    it.effect('should fail to create', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 409,
          body: { _tag: 'NoConnection' } satisfies Api.NoConnectionErrorDto,
        }))
        const dojos = yield* DojoRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(
          dojos.create({ topic: DojoTopic.make('Rust'), model: null, effort: null }),
        )

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: 'InfrastructureException',
        })
      }),
    )
  })

  describe("given main refuses a level the model doesn't support", () => {
    it.effect('should fail as effort not supported', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 422,
          body: { _tag: 'EffortNotSupported' } satisfies Api.EffortNotSupportedErrorDto,
        }))
        const dojos = yield* DojoRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(
          dojos.setModelAndEffort({
            dojoId: DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f'),
            model: ModelId.make('haiku'),
            effort: 'high',
          }),
        )

        // Then
        expect(error._tag).toEqual('EffortNotSupportedException')
      }),
    )
  })

  describe('given main answers with a body that breaks the DTO', () => {
    it.effect('should fail to list, without retrying', () =>
      Effect.gen(function* () {
        // Given
        const invoke = countingInvoke(async () => ({
          status: 200,
          body: [{ id: 'rust', name: 'Rust', phase: 'planning', turn: 'tutor' }],
        }))
        const dojos = yield* DojoRepository.pipe(Effect.provide(layer(invoke)))

        // When
        const error = yield* Effect.flip(dojos.list)

        // Then
        expect({ attempts: invoke.attempts(), error: error._tag }).toEqual({
          attempts: 1,
          error: 'InfrastructureException',
        })
      }),
    )
  })
})

// Main's side of the channels, answering with the API's DTOs.
function stubMain(main: MainState): Invoke {
  let dojos: ReadonlyArray<Api.DojoDto> = main.dojos.map((dojo) => ({
    id: dojo.id,
    name: dojo.name,
    phase: dojo.phase,
    turn: dojo.turn,
    model: dojo.model,
    effort: dojo.effort,
    missionSaved: dojo.missionSaved,
    archived: dojo.archived,
  }))
  const claudeCodeUnavailable = {
    status: 409,
    body: { _tag: 'ClaudeCodeUnavailable' } satisfies Api.ClaudeCodeUnavailableErrorDto,
  }
  return async (channel, body) => {
    switch (channel) {
      case 'dojo.list':
        return { status: 200, body: dojos }
      case 'dojo.create': {
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        const { topic, model = null, effort = null } = body as Api.CreateDojoRequestDto
        const created: Api.DojoDto = {
          id: DojoId.make(crypto.randomUUID()),
          name: topic,
          phase: 'planning',
          turn: 'tutor',
          model,
          effort,
          missionSaved: false,
          archived: false,
        }
        dojos = [created, ...dojos]
        return { status: 201, body: created }
      }
      case 'dojo.setModelAndEffort': {
        if (main.claudeCodeUnavailable === true) return claudeCodeUnavailable
        const { dojoId, model, effort } = body as Api.SetModelAndEffortRequestDto
        dojos = dojos.map((dojo) => (dojo.id === dojoId ? { ...dojo, model, effort } : dojo))
        return { status: 200, body: { model, effort } satisfies Api.ModelAndEffortDto }
      }
      case 'dojo.archive': {
        const { dojoId } = body as Api.ArchiveDojoRequestDto
        dojos = dojos.map((dojo) =>
          dojo.id === dojoId ? { ...dojo, turn: 'learner', archived: true } : dojo,
        )
        return { status: 200, body: {} }
      }
      case 'dojo.restore': {
        const { dojoId } = body as Api.RestoreDojoRequestDto
        dojos = dojos.map((dojo) => (dojo.id === dojoId ? { ...dojo, archived: false } : dojo))
        return { status: 200, body: {} }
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
