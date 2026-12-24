import { DojoId, LessonNumber, type Phase } from '@dojo/api-schema'
import { describe, expect, it } from 'vitest'

import { Dojo } from './dojo.entity'
import type { LessonSummary } from './lesson-summary.entity'

describe('Dojo', () => {
  describe('given a session about its newest lesson', () => {
    it.each(['planning', 'studying', 'reviewing'] as const)(
      'should name it as current while %s, whatever the order of the list',
      (phase) => {
        // Given
        const dojo = inPhase(phase)

        // When
        const current = dojo.currentLesson([lesson(2), lesson(3), lesson(1)])

        // Then
        expect(current).toEqual(3)
      },
    )
  })

  describe('given a ready Dojo', () => {
    it('should name no lesson as current', () => {
      // Given
      const dojo = inPhase('ready')

      // When
      const current = dojo.currentLesson([lesson(1), lesson(2)])

      // Then
      expect(current).toEqual(null)
    })
  })

  describe('given no lessons yet', () => {
    it('should name no lesson as current', () => {
      // Given
      const dojo = inPhase('planning')

      // When
      const current = dojo.currentLesson([])

      // Then
      expect(current).toEqual(null)
    })
  })
})

function inPhase(phase: Phase) {
  return new Dojo({
    id: DojoId.make('0f8c2a6e-6a3b-4c1d-9e2f-3b4a5c6d7e8f'),
    name: 'Rust',
    phase,
    turn: 'learner',
  })
}

function lesson(number: number): LessonSummary {
  return { number: LessonNumber.make(number), status: 'agreeing' }
}
