import { type DojoDto, DojoId, ModelId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { Deferred, Effect, Fiber, Layer, Option, Ref } from 'effect'

import * as SessionSupervisor from '@/application/supervisors/session/session.supervisor'
import * as ClaudeCodeMother from '@/domain/entities/claude-code.mother'
import { Connection } from '@/domain/entities/connection.entity'
import { LiveSession } from '@/domain/entities/dojo.entity'
import { ModelInfo } from '@/domain/entities/model-info.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'
import { type ProviderEvent, ProviderRepository } from '@/domain/repositories/provider.repository'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'
import { sendMessageController } from '@/infrastructure/controllers/session/send-message.controller'
import * as InMemoryClientEventRepository from '@/infrastructure/repositories/client-event/in-memory-client-event.repository'
import * as InMemoryConnectionRepository from '@/infrastructure/repositories/connection/in-memory-connection.repository'
import * as InMemoryDojoRepository from '@/infrastructure/repositories/dojo/in-memory-dojo.repository'
import * as InMemoryLearningRecordRepository from '@/infrastructure/repositories/files/in-memory-learning-record.repository'
import * as InMemoryMissionRepository from '@/infrastructure/repositories/files/in-memory-mission.repository'
import * as InMemoryLessonProgressRepository from '@/infrastructure/repositories/lesson/in-memory-lesson-progress.repository'
import * as InMemoryMcpServerRepository from '@/infrastructure/repositories/mcp-server/in-memory-mcp-server.repository'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'
import * as InMemoryTranscriptRepository from '@/infrastructure/repositories/transcript/in-memory-transcript.repository'

import { createDojoController } from './create-dojo.controller'
import { setModelAndEffortController } from './set-model-and-effort.controller'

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

describe('setModelAndEffortController', () => {
  describe('given a Dojo with a live session', () => {
    it.effect('should store the model and effort and apply them to the session', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'sonnet',
          effort: 'high',
        })

        // Then
        expect({ response, ...(yield* sideEffects(dojoId)) }).toEqual({
          response: { status: 200, body: { model: 'sonnet', effort: 'high' } },
          stored: { model: Option.some('sonnet'), effort: Option.some('high') },
          changes: [
            { _tag: 'SetModel', model: 'sonnet' },
            { _tag: 'SetEffort', effort: Option.some('high') },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect('should send no level for Default', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'sonnet',
          effort: null,
        })

        // Then
        expect({ response, ...(yield* sideEffects(dojoId)) }).toEqual({
          response: { status: 200, body: { model: 'sonnet', effort: null } },
          stored: { model: Option.some('sonnet'), effort: Option.none() },
          changes: [
            { _tag: 'SetModel', model: 'sonnet' },
            { _tag: 'SetEffort', effort: Option.none() },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a provider updated since the session opened', () => {
    it.effect('should leave the old session alone and start the next one with the choice', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.script(REPLIED)
        const dojoId = yield* liveDojo()
        yield* InMemoryClientEventRepository.awaitPublished(2)
        yield* provider.update

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'sonnet',
          effort: 'high',
        })
        yield* sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: '¿Y ahora?' }] })

        // Then
        expect({ response, sessions: yield* openedSessions() }).toEqual({
          response: { status: 200, body: { model: 'sonnet', effort: 'high' } },
          sessions: [
            { model: Option.none(), effort: Option.none(), changes: [], closed: true },
            {
              model: Option.some('sonnet'),
              effort: Option.some('high'),
              changes: [],
              closed: false,
            },
          ],
        })
      }).pipe(Effect.provide(fakes())),
    )

    it.effect("should let a working tutor's turn end before closing the old session", () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        const dojoId = yield* liveDojo()
        yield* provider.update

        // When
        yield* setModelAndEffortController({ dojoId, model: 'sonnet', effort: 'high' })
        const whileWorking = yield* openedSessions()
        yield* provider.emit([{ _tag: 'TurnEnded', reason: 'completed' }])
        yield* provider.awaitSessions((sessions) => sessions.every(({ closed }) => closed))

        // Then
        const old = { model: Option.none(), effort: Option.none(), changes: [] }
        expect({ whileWorking, afterTurn: yield* openedSessions() }).toEqual({
          whileWorking: [{ ...old, closed: false }],
          afterTurn: [{ ...old, closed: true }],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe('given a session still opening when the choice is stored', () => {
    it.effect('should apply it to that session once it opens', () => {
      const gate = { opening: Deferred.makeUnsafe<void>(), go: Deferred.makeUnsafe<void>() }
      return Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* provider.script(REPLIED)
        const dojoId = yield* liveDojo()
        yield* InMemoryClientEventRepository.awaitPublished(2)
        yield* provider.update
        const sending = yield* Effect.forkChild(
          sendMessageController({ dojoId, segments: [{ _tag: 'Text', text: '¿Y ahora?' }] }),
        )
        yield* Deferred.await(gate.opening)

        // When
        const choosing = yield* Effect.forkChild(
          setModelAndEffortController({ dojoId, model: 'sonnet', effort: 'high' }),
        )
        while (Option.isNone((yield* sideEffects(dojoId)).stored.model ?? Option.none()))
          yield* Effect.yieldNow
        yield* Deferred.succeed(gate.go, undefined)
        yield* Fiber.join(sending)
        const response = yield* Fiber.join(choosing)

        // Then
        expect({ response, reopened: (yield* openedSessions()).at(-1) }).toEqual({
          response: { status: 200, body: { model: 'sonnet', effort: 'high' } },
          reopened: {
            model: Option.none(),
            effort: Option.none(),
            changes: [
              { _tag: 'SetModel', model: 'sonnet' },
              { _tag: 'SetEffort', effort: Option.some('high') },
            ],
            closed: false,
          },
        })
      }).pipe(Effect.provide(fakes(resumingBehind(gate))))
    })
  })

  describe('given a session that records its native id while the models are listed', () => {
    it.effect('should store the model and effort and keep the native id', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'sonnet',
          effort: 'high',
        })

        // Then
        const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore
        const dojo = (yield* Ref.get(dojos.dojos)).find((stored) => stored.id === dojoId)
        expect({
          response,
          stored: {
            model: dojo?.model,
            effort: dojo?.effort,
            nativeId: Option.flatMap(Option.fromUndefinedOr(dojo), (stored) =>
              Option.flatMap(stored.liveSession, (live) => live.nativeId),
            ),
          },
        }).toEqual({
          response: { status: 200, body: { model: 'sonnet', effort: 'high' } },
          stored: {
            model: Option.some('sonnet'),
            effort: Option.some('high'),
            nativeId: Option.some(NATIVE_ID),
          },
        })
      }).pipe(Effect.provide(fakes(namingWhileListing))),
    )
  })

  describe('given a Claude Code removed since the session opened', () => {
    it.effect('should fail for want of it, storing and applying nothing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(provider.claudeCode, ClaudeCodeMother.missing())

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'haiku',
          effort: null,
        })

        // Then
        expect({ response, ...(yield* sideEffects(dojoId)) }).toEqual({
          response: { status: 409, body: { _tag: 'ClaudeCodeUnavailable' } },
          stored: { model: Option.none(), effort: Option.none() },
          changes: [],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a level the model doesn't support", () => {
    it.effect('should refuse it, storing and applying nothing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'haiku',
          effort: 'high',
        })

        // Then
        expect({ response, ...(yield* sideEffects(dojoId)) }).toEqual({
          response: { status: 422, body: { _tag: 'EffortNotSupported' } },
          stored: { model: Option.none(), effort: Option.none() },
          changes: [],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a model the provider doesn't offer", () => {
    it.effect('should refuse it, storing and applying nothing', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'gpt',
          effort: null,
        })

        // Then
        expect({ response, ...(yield* sideEffects(dojoId)) }).toEqual({
          response: { status: 400, body: { _tag: 'InvalidRequest' } },
          stored: { model: Option.none(), effort: Option.none() },
          changes: [],
        })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a Dojo that doesn't exist", () => {
    it.effect('should fail as not found', () =>
      Effect.gen(function* () {
        // Given
        yield* connect()

        // When
        const response = yield* setModelAndEffortController({
          dojoId: DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d'),
          model: 'sonnet',
          effort: null,
        })

        // Then
        expect(response).toEqual({ status: 404, body: { _tag: 'DojoNotFound' } })
      }).pipe(Effect.provide(fakes())),
    )
  })

  describe("given a level that isn't one", () => {
    it.effect('should fail as an invalid request', () =>
      Effect.gen(function* () {
        // Given
        const dojoId = yield* liveDojo()

        // When
        const response = yield* setModelAndEffortController({
          dojoId,
          model: 'sonnet',
          effort: 'default',
        })

        // Then
        expect(response).toEqual({ status: 400, body: { _tag: 'InvalidRequest' } })
      }).pipe(Effect.provide(fakes())),
    )
  })
})

function fakes(provider: Layer.Layer<ProviderRepository> | Layer.Layer<never> = Layer.empty) {
  return SessionSupervisor.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        InMemoryDojoRepository.layer,
        InMemoryProviderRepository.layer,
        InMemoryConnectionRepository.layer,
        InMemoryTranscriptRepository.layer,
        InMemoryClientEventRepository.layer,
        InMemoryLearningRecordRepository.layer,
        InMemoryMissionRepository.layer,
        InMemoryMcpServerRepository.layer,
        InMemoryLessonProgressRepository.layer,
        provider,
      ),
    ),
  )
}

const NATIVE_ID = SessionNativeId.make('native-1')

// The in-memory provider, whose listModels first stores the native id of each Dojo's live
// session, as the supervisor does when the CLI names its session.
const namingWhileListing = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const provider = yield* ProviderRepository
    const dojos = yield* DojoRepository
    return ProviderRepository.of({
      ...provider,
      listModels: (credentials) =>
        Effect.gen(function* () {
          for (const dojo of yield* dojos.list)
            for (const live of Option.toArray(dojo.liveSession))
              yield* dojos.save(
                dojo.withLiveSession(
                  new LiveSession({ id: live.id, nativeId: Option.some(NATIVE_ID) }),
                ),
              )
          return yield* provider.listModels(credentials)
        }),
    })
  }),
).pipe(Layer.provide(Layer.merge(InMemoryProviderRepository.layer, InMemoryDojoRepository.layer)))

// The in-memory provider, whose resumed sessions open only once the gate lets them go.
const resumingBehind = (gate: { opening: Deferred.Deferred<void>; go: Deferred.Deferred<void> }) =>
  Layer.effect(
    ProviderRepository,
    Effect.gen(function* () {
      const provider = yield* ProviderRepository
      return ProviderRepository.of({
        ...provider,
        open: (spec) =>
          Effect.gen(function* () {
            if (Option.isSome(spec.resume)) {
              yield* Deferred.succeed(gate.opening, undefined)
              yield* Deferred.await(gate.go)
            }
            return yield* provider.open(spec)
          }),
      })
    }),
  ).pipe(Layer.provide(InMemoryProviderRepository.layer))

const REPLIED: ReadonlyArray<ProviderEvent> = [
  { _tag: 'SessionStarted', nativeId: NATIVE_ID },
  { _tag: 'TurnEnded', reason: 'completed' },
]

const openedSessions = Effect.fn(function* () {
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  return (yield* provider.sessions).map(({ spec, changes, closed }) => ({
    model: spec.model,
    effort: spec.effort,
    changes,
    closed,
  }))
})

const connect = Effect.fn(function* () {
  const connections = yield* InMemoryConnectionRepository.InMemoryConnectionStore
  yield* Ref.set(
    connections.connection,
    new Connection({ inUse: Option.some('claude-code'), apiKey: Option.none() }),
  )
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  yield* Ref.set(provider.models, [SONNET, HAIKU])
})

// A Dojo created with no choice, whose first session is open.
const liveDojo = Effect.fn(function* () {
  yield* connect()
  const created = yield* createDojoController({
    topic: 'Rust para firmware',
    model: null,
    effort: null,
  })
  return DojoId.make((created.body as DojoDto).id)
})

const sideEffects = Effect.fn(function* (dojoId: DojoId) {
  const dojos = yield* InMemoryDojoRepository.InMemoryDojoStore
  const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
  const dojo = (yield* Ref.get(dojos.dojos)).find((stored) => stored.id === dojoId)
  return {
    stored: { model: dojo?.model, effort: dojo?.effort },
    changes: (yield* provider.sessions).flatMap((session) => session.changes),
  }
})
