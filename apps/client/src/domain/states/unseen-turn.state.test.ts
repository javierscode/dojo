import { DojoId } from '@dojo/api-schema'
import { describe, expect, it } from 'vitest'

import { initialUnseenTurn, type UnseenTurnState, watched } from './unseen-turn.state'

const RUST = DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f')
const GO = DojoId.make('9a7b6c5d-4e3f-4a1b-8c2d-1e0f9a8b7c6d')

describe('UnseenTurnState', () => {
  describe('given a Dojo just opened with its conversation out of sight', () => {
    it("should take the learner's turn as seen", () => {
      // Given
      const state = watched({ dojoId: RUST, turn: undefined, inSight: false })(initialUnseenTurn)

      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: false })(state)

      // Then
      expect(next).toEqual({ status: 'seen', dojoId: RUST, turn: 'learner' })
    })
  })

  describe("given the tutor's turn", () => {
    const state: UnseenTurnState = { status: 'seen', dojoId: RUST, turn: 'tutor' }

    it('should be unseen once it ends out of sight', () => {
      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: false })(state)

      // Then
      expect(next).toEqual({ status: 'unseen', dojoId: RUST, turn: 'learner' })
    })

    it('should be seen once it ends in sight', () => {
      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: true })(state)

      // Then
      expect(next).toEqual({ status: 'seen', dojoId: RUST, turn: 'learner' })
    })

    it("should ignore another Dojo opened on the learner's turn", () => {
      // When
      const next = watched({ dojoId: GO, turn: 'learner', inSight: false })(state)

      // Then
      expect(next).toEqual({ status: 'seen', dojoId: GO, turn: 'learner' })
    })
  })

  describe('given a turn that ended unseen', () => {
    const state: UnseenTurnState = { status: 'unseen', dojoId: RUST, turn: 'learner' }

    it('should stay the same state while out of sight', () => {
      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: false })(state)

      // Then
      expect(next).toBe(state)
    })

    it('should be seen once the conversation is in sight', () => {
      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: true })(state)

      // Then
      expect(next).toEqual({ status: 'seen', dojoId: RUST, turn: 'learner' })
    })

    it('should be seen once the tutor works again', () => {
      // When
      const next = watched({ dojoId: RUST, turn: 'tutor', inSight: false })(state)

      // Then
      expect(next).toEqual({ status: 'seen', dojoId: RUST, turn: 'tutor' })
    })
  })

  describe("given the learner's turn, seen", () => {
    it('should stay the same state once out of sight', () => {
      // Given
      const state: UnseenTurnState = { status: 'seen', dojoId: RUST, turn: 'learner' }

      // When
      const next = watched({ dojoId: RUST, turn: 'learner', inSight: false })(state)

      // Then
      expect(next).toBe(state)
    })
  })
})
