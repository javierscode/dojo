import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { ApiKey, ModelId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import { Effect, type Layer, Option, Redacted, Stream } from 'effect'

import { ProviderRepository } from '@/domain/repositories/provider.repository'

export const providerRepositoryConformance = (
  layer: Layer.Layer<ProviderRepository, unknown>,
): void => {
  describe('ProviderRepository', () => {
    describe('given a Claude Code installed', () => {
      it.effect('should say it is ready, and its version', () =>
        Effect.gen(function* () {
          // Given
          const provider = yield* ProviderRepository

          // When
          const { status, installed } = yield* provider.claudeCode

          // Then
          expect({ status, versioned: Option.isSome(installed) }).toEqual({
            status: 'ready',
            versioned: true,
          })
        }).pipe(Effect.provide(layer)),
      )
    })

    describe('given API key credentials', () => {
      it.effect('should check them to one of the connection checks', () =>
        Effect.gen(function* () {
          // Given
          const provider = yield* ProviderRepository

          // When
          const check = yield* provider.checkConnection({
            method: 'api-key',
            apiKey: Redacted.make(ApiKey.make('sk-ant-invalid-0000')),
          })

          // Then
          expect(['passed', 'invalid-key', 'no-login']).toContain(check)
        }).pipe(Effect.provide(layer)),
      )
    })

    describe('given Claude Code login credentials', () => {
      it.effect(
        'should check them to found or no login',
        () =>
          Effect.gen(function* () {
            // Given
            const provider = yield* ProviderRepository

            // When
            const check = yield* provider.checkConnection({ method: 'claude-code' })

            // Then
            expect(['passed', 'no-login']).toContain(check)
          }).pipe(Effect.provide(layer)),
        30_000,
      )
    })

    describe('given Claude Code login credentials to list the models with', () => {
      it.effect(
        'should list at least one, each with a name',
        () =>
          Effect.gen(function* () {
            // Given
            const provider = yield* ProviderRepository

            // When
            const models = yield* provider.listModels({ method: 'claude-code' })

            // Then
            expect({
              some: models.length > 0,
              unnamed: models.filter((model) => model.name.trim() === ''),
            }).toEqual({ some: true, unnamed: [] })
          }).pipe(Effect.provide(layer)),
        30_000,
      )
    })

    describe('given an open session', () => {
      it.effect(
        'should stream the reply to a message and end the turn',
        () =>
          Effect.gen(function* () {
            // Given
            const provider = yield* ProviderRepository
            const cwd = yield* temporaryFolder
            const session = yield* provider.open({
              cwd,
              credentials: { method: 'claude-code' },
              systemPrompt: 'You are a terse assistant.',
              model: Option.some(ModelId.make('claude-haiku-5-5')),
              effort: Option.none(),
              resume: Option.none(),
              mcp: { url: 'http://127.0.0.1:4100/mcp', token: 't'.repeat(64) },
              validateWrite: () => Effect.succeed([]),
            })

            // When
            yield* session.send([{ text: 'Reply with the single word: pong' }])
            const events = yield* session.events.pipe(
              Stream.takeUntil((event) => event._tag === 'TurnEnded'),
              Stream.runCollect,
            )

            // Then
            const nativeId = yield* session.nativeId
            const text = events
              .flatMap((event) => (event._tag === 'TextDelta' ? [event.text] : []))
              .join('')
              .toLowerCase()
            expect({
              first: events[0],
              repliedPong: text.includes('pong'),
              last: events.at(-1),
              outdated: yield* session.outdated,
            }).toEqual({
              first: { _tag: 'SessionStarted', nativeId },
              repliedPong: true,
              last: { _tag: 'TurnEnded', reason: 'completed' },
              outdated: false,
            })
          }).pipe(Effect.scoped, Effect.provide(layer)),
        60_000,
      )

      it.effect(
        'should end a turn it interrupts as interrupted',
        () =>
          Effect.gen(function* () {
            // Given
            const provider = yield* ProviderRepository
            const cwd = yield* temporaryFolder
            const session = yield* provider.open({
              cwd,
              credentials: { method: 'claude-code' },
              systemPrompt: 'You are a terse assistant.',
              model: Option.some(ModelId.make('claude-haiku-5-5')),
              effort: Option.none(),
              resume: Option.none(),
              mcp: { url: 'http://127.0.0.1:4100/mcp', token: 't'.repeat(64) },
              validateWrite: () => Effect.succeed([]),
            })
            yield* session.send([{ text: 'Count from 1 to 300, one number per line.' }])
            yield* session.events.pipe(
              Stream.takeUntil((event) => event._tag === 'TextDelta'),
              Stream.runDrain,
            )

            // When
            yield* session.interrupt
            const events = yield* session.events.pipe(
              Stream.takeUntil((event) => event._tag === 'TurnEnded'),
              Stream.runCollect,
            )

            // Then
            expect(events.at(-1)).toEqual({ _tag: 'TurnEnded', reason: 'interrupted' })
          }).pipe(Effect.scoped, Effect.provide(layer)),
        60_000,
      )
    })
  })
}

const temporaryFolder = Effect.acquireRelease(
  Effect.promise(() => mkdtemp(join(tmpdir(), 'dojo-provider-'))),
  (folder) => Effect.promise(() => rm(folder, { recursive: true, force: true })),
)
