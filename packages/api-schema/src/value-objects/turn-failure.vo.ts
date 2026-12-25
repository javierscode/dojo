import * as Schema from 'effect/Schema'

/** Why a turn failed, as the chat names it. */
export const TurnFailure = Schema.Literals([
  'auth',
  'usage-limit',
  'connection',
  'claude-code',
  'crash',
])
export type TurnFailure = typeof TurnFailure.Type
