import * as Schema from 'effect/Schema'

import { ClaudeCodeStatus } from '../../value-objects/claude-code-status.vo'

/** This Mac's Claude Code: its version, null when there is none, and the oldest Dojo runs on. */
export const ClaudeCodeDto = Schema.Struct({
  status: ClaudeCodeStatus,
  installed: Schema.NullOr(Schema.String),
  required: Schema.String,
})
export type ClaudeCodeDto = typeof ClaudeCodeDto.Type
