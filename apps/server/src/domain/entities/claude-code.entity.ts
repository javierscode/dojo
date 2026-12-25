import { ClaudeCodeStatus } from '@dojo/api-schema'
import { Effect, Schema } from 'effect'

import { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'

/**
 * The Claude Code on the learner's Mac, which every session runs on, whichever the connection.
 * `installed` is its version, none when there is none, and `required` the oldest Dojo runs on.
 */
export class ClaudeCode extends Schema.Class<ClaudeCode, { readonly brand: unique symbol }>(
  'ClaudeCode',
)({
  status: ClaudeCodeStatus,
  installed: Schema.Option(Schema.String),
  required: Schema.String,
}) {
  requireReady(): Effect.Effect<void, ClaudeCodeUnavailableException> {
    return this.status === 'ready' ? Effect.void : Effect.fail(new ClaudeCodeUnavailableException())
  }
}
