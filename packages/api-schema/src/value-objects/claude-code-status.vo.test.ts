import { describe, expect, it } from '@effect/vitest'
import * as Effect from 'effect/Effect'
import * as Schema from 'effect/Schema'

import { ClaudeCodeStatus } from './claude-code-status.vo'

describe('ClaudeCodeStatus', () => {
  describe('given a status Claude Code can have', () => {
    it.effect.each(['ready', 'missing', 'outdated', 'too-new'])('should decode %s', (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ClaudeCodeStatus)

        // When
        const status = yield* decode(input)

        // Then
        expect(status).toEqual(input)
      }),
    )
  })

  describe('given anything else', () => {
    it.effect.each(['found', 'Ready', '', null, 1])('should fail to decode %s', (input) =>
      Effect.gen(function* () {
        // Given
        const decode = Schema.decodeUnknownEffect(ClaudeCodeStatus)

        // When
        const error = yield* Effect.flip(decode(input))

        // Then
        expect(error._tag).toEqual('SchemaError')
      }),
    )
  })
})
