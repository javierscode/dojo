import { DojoId, DojoTopic, ModelId } from '@dojo/api-schema'
import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import type * as Layer from 'effect/Layer'

import { Dojo } from '@/domain/entities/dojo.entity'
import { DojoRepository } from '@/domain/repositories/dojo.repository'

/** What main holds: its Dojos, newest first, and whether no Claude Code can run their tutors. */
export type MainState = { dojos: ReadonlyArray<Dojo>; claudeCodeUnavailable?: boolean }

const RUST = new Dojo({
  id: DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f'),
  name: 'Rust para firmware',
  phase: 'planning',
  turn: 'learner',
  missionSaved: true,
})

const BREAD = new Dojo({
  id: DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d'),
  name: 'pan de masa madre',
  phase: 'planning',
  turn: 'tutor',
})

export const dojoRepositoryConformance = (
  given: (main: MainState) => Layer.Layer<DojoRepository>,
): void => {
  describe('DojoRepository', () => {
    describe('given no Dojos', () => {
      it.effect('should list none', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const listed = yield* dojos.list

          // Then
          expect(listed).toEqual([])
        }).pipe(Effect.provide(given({ dojos: [] }))),
      )
    })

    describe('given Dojos in main', () => {
      it.effect("should list them in main's order", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const listed = yield* dojos.list

          // Then
          expect(listed).toEqual([BREAD, RUST])
        }).pipe(Effect.provide(given({ dojos: [BREAD, RUST] }))),
      )
    })

    describe('given a topic', () => {
      it.effect('should create a Dojo named by it, with its tutor working, listed first', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const created = yield* dojos.create({
            topic: DojoTopic.make('Sourdough'),
            model: null,
            effort: null,
          })

          // Then
          const expected = new Dojo({
            id: created.id,
            name: 'Sourdough',
            phase: 'planning',
            turn: 'tutor',
          })
          expect({ created, after: yield* dojos.list }).toEqual({
            created: expected,
            after: [expected, RUST],
          })
        }).pipe(Effect.provide(given({ dojos: [RUST] }))),
      )

      it.effect('should create it with the model and effort chosen', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const created = yield* dojos.create({
            topic: DojoTopic.make('Sourdough'),
            model: ModelId.make('sonnet'),
            effort: 'high',
          })

          // Then
          expect({ model: created.model, effort: created.effort }).toEqual({
            model: 'sonnet',
            effort: 'high',
          })
        }).pipe(Effect.provide(given({ dojos: [] }))),
      )
    })

    describe('given a model and effort for a Dojo', () => {
      it.effect('should store them on the Dojo', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const chosen = yield* dojos.setModelAndEffort({
            dojoId: RUST.id,
            model: ModelId.make('sonnet'),
            effort: 'xhigh',
          })

          // Then
          expect({ chosen, after: yield* dojos.list }).toEqual({
            chosen: { model: 'sonnet', effort: 'xhigh' },
            after: [new Dojo({ ...RUST, model: ModelId.make('sonnet'), effort: 'xhigh' })],
          })
        }).pipe(Effect.provide(given({ dojos: [RUST] }))),
      )
    })

    describe('given no Claude Code to run a tutor', () => {
      it.effect('should fail for want of it to create a Dojo and to change a model', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          const creating = yield* Effect.flip(
            dojos.create({ topic: DojoTopic.make('Sourdough'), model: null, effort: null }),
          )
          const changing = yield* Effect.flip(
            dojos.setModelAndEffort({
              dojoId: RUST.id,
              model: ModelId.make('sonnet'),
              effort: 'xhigh',
            }),
          )

          // Then
          expect({ errors: [creating._tag, changing._tag], after: yield* dojos.list }).toEqual({
            errors: ['ClaudeCodeUnavailableException', 'ClaudeCodeUnavailableException'],
            after: [RUST],
          })
        }).pipe(Effect.provide(given({ dojos: [RUST], claudeCodeUnavailable: true }))),
      )
    })

    describe('given a Dojo whose tutor works', () => {
      it.effect("should archive it, its tutor's turn stopped", () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          yield* dojos.archive(BREAD.id)

          // Then
          expect(yield* dojos.list).toEqual([
            new Dojo({ ...BREAD, turn: 'learner', archived: true }),
            RUST,
          ])
        }).pipe(Effect.provide(given({ dojos: [BREAD, RUST] }))),
      )
    })

    describe('given an archived Dojo', () => {
      it.effect('should restore it as it was', () =>
        Effect.gen(function* () {
          // Given
          const dojos = yield* DojoRepository

          // When
          yield* dojos.restore(RUST.id)

          // Then
          expect(yield* dojos.list).toEqual([BREAD, RUST])
        }).pipe(Effect.provide(given({ dojos: [BREAD, new Dojo({ ...RUST, archived: true })] }))),
      )
    })
  })
}
