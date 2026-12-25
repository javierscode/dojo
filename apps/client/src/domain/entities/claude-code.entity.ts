import { ClaudeCodeStatus } from '@dojo/api-schema'
import * as Schema from 'effect/Schema'

/** The Claude Code on this Mac, which every tutor runs on, whichever connection is in use. */
export class ClaudeCode extends Schema.Class<ClaudeCode, { readonly brand: unique symbol }>(
  'ClaudeCode',
)({
  status: ClaudeCodeStatus,
  /** The version found; null when none is. */
  installed: Schema.NullOr(Schema.String),
  /** The oldest version Dojo runs on. */
  required: Schema.String,
}) {
  get ready(): boolean {
    return this.status === 'ready'
  }
}
