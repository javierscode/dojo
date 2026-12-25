import * as Schema from 'effect/Schema'

/** Why a turn failed. Transcripts keep it, so no reason is named after one provider. */
export const TurnFailure = Schema.Literals([
  'auth',
  'usage-limit',
  'connection',
  'provider-unavailable',
  'crash',
])
export type TurnFailure = typeof TurnFailure.Type
