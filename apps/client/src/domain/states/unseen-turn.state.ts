import type { DojoId, Turn } from '@dojo/api-schema'

/**
 * Whether the tutor ended its turn while the open Dojo's conversation was out of sight. A turn the
 * learner already had when it went out of sight stays seen: they know about it, and a mark on every
 * learner's turn would stay lit for a whole lesson.
 */
export type UnseenTurnState = {
  readonly status: 'seen' | 'unseen'
  readonly dojoId: DojoId | null
  /** The turn last seen or missed; undefined until the transcript gives it. */
  readonly turn: Turn | undefined
}

export type WatchedConversation = {
  readonly dojoId: DojoId | null
  readonly turn: Turn | undefined
  readonly inSight: boolean
}

export const initialUnseenTurn: UnseenTurnState = {
  status: 'seen',
  dojoId: null,
  turn: undefined,
}

export const watched =
  ({ dojoId, turn, inSight }: WatchedConversation) =>
  (state: UnseenTurnState): UnseenTurnState => {
    const sameDojo = state.dojoId === dojoId
    const missed = state.status === 'unseen' || state.turn === 'tutor'
    const status = !inSight && sameDojo && turn === 'learner' && missed ? 'unseen' : 'seen'
    return sameDojo && state.turn === turn && state.status === status
      ? state
      : { status, dojoId, turn }
  }
