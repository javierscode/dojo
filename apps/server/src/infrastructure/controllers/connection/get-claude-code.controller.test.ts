import { describe, expect, it } from '@effect/vitest'
import { Effect, Option, Ref } from 'effect'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import * as InMemoryProviderRepository from '@/infrastructure/repositories/provider/in-memory-provider.repository'

import { getClaudeCodeController } from './get-claude-code.controller'

describe('getClaudeCodeController', () => {
  describe.each([
    { status: 'ready', installed: '2.1.120' },
    { status: 'missing', installed: null },
    { status: 'outdated', installed: '2.0.14' },
    { status: 'too-new', installed: '3.0.0' },
  ] as const)("given this Mac's Claude Code is $status", ({ status, installed }) => {
    it.effect('should get its status with its version and the one Dojo requires', () =>
      Effect.gen(function* () {
        // Given
        const provider = yield* InMemoryProviderRepository.InMemoryProviderStore
        yield* Ref.set(
          provider.claudeCode,
          new ClaudeCode({
            status,
            installed: Option.fromNullOr(installed),
            required: '2.1.100',
          }),
        )

        // When
        const response = yield* getClaudeCodeController({})

        // Then
        expect(response).toEqual({
          status: 200,
          body: { status, installed, required: '2.1.100' },
        })
      }).pipe(Effect.provide(InMemoryProviderRepository.layer)),
    )
  })
})
