import * as Schema from 'effect/Schema'

/**
 * Whether Dojo can run on this Mac's Claude Code. `too-new` is one of a later major version than
 * Dojo supports, which updating Claude Code would not fix.
 */
export const ClaudeCodeStatus = Schema.Literals(['ready', 'missing', 'outdated', 'too-new'])
export type ClaudeCodeStatus = typeof ClaudeCodeStatus.Type
