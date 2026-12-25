import * as Api from '@dojo/api-schema'
import type { DojoId, Seq, Turn } from '@dojo/api-schema'
import { useQueryClient } from '@tanstack/react-query'
import * as Option from 'effect/Option'
import * as Schema from 'effect/Schema'
import { useLayoutEffect, useRef } from 'react'

import { useRuntime } from '@/application/contexts/app/runtime.context'
import { Dojo } from '@/domain/entities/dojo.entity'
import type { LessonDraft } from '@/domain/entities/lesson-draft.entity'
import type { Transcript, TranscriptEvent } from '@/domain/entities/transcript.entity'
import { ServerEventRepository } from '@/domain/repositories/server-event.repository'

/**
 * Applies the open Dojo's pushed events to its queries, and every other Dojo's to the list; mount
 * it above them, so it subscribes first. With no Dojo open, every Dojo is another one.
 */
export function useDojoEvents(dojoId: DojoId | null) {
  const runtime = useRuntime()
  const queryClient = useQueryClient()
  // Kept across Dojos, since a Dojo left behind keeps pushing its turns while another is open.
  const pushedTurns = useRef(new Map<DojoId, PushedTurn>())
  // A layout effect runs before any query below starts fetching in its own effects.
  useLayoutEffect(() => {
    const key = dojoId === null ? null : ['transcript', dojoId, 'live']
    let pending: Array<TranscriptEvent> = []
    let frame: number | null = null

    // The transcript is the source of the turn while subscribed, so the list copies it after every
    // reload of either. Writing only on a difference keeps the list's own update from looping.
    const setListedTurn = (id: DojoId, turn: Turn) => {
      const dojos = queryClient.getQueryData<ReadonlyArray<Dojo>>(['dojos'])
      if (!dojos?.some((dojo) => dojo.id === id && dojo.turn !== turn)) return
      queryClient.setQueryData(
        ['dojos'],
        dojos.map((dojo) => (dojo.id === id ? new Dojo({ ...dojo, turn }) : dojo)),
      )
    }
    // A list read that left before a pushed turn lands after it, so every other Dojo's last pushed
    // turn goes back on each reload of the list.
    const syncTurn = () => {
      const turn = key === null ? undefined : queryClient.getQueryData<Transcript>(key)?.turn
      if (dojoId !== null && turn !== undefined) setListedTurn(dojoId, turn)
      for (const [id, pushed] of pushedTurns.current)
        if (id !== dojoId) setListedTurn(id, pushed.turn)
    }
    const pushTurn = (id: DojoId, pushed: PushedTurn) => {
      const last = pushedTurns.current.get(id)
      if (last !== undefined && last.seq >= pushed.seq) return
      pushedTurns.current.set(id, pushed)
    }

    const flush = (key: ReadonlyArray<string>) => {
      if (frame !== null) cancelAnimationFrame(frame)
      frame = null
      const current = queryClient.getQueryData<Transcript>(key)
      if (current === undefined) {
        // The fetch in flight reads them anyway; with none in flight a later fetch will.
        if (queryClient.getQueryState(key)?.fetchStatus !== 'fetching') pending = []
        return
      }
      const next = pending.reduce((transcript, event) => transcript.apply(event), current)
      pending = []
      if (next !== current) queryClient.setQueryData(key, next)
    }

    const unsubscribeEvents = runtime.runSync(
      ServerEventRepository.useSync((events) =>
        events.subscribe('dojo', (payload) => {
          const event = decodeDojoEvent(payload)
          if (Option.isNone(event)) return
          // It may have started on an updated Claude CLI, where the same id names a newer model.
          if (event.value._tag === 'SessionStarted')
            void queryClient.invalidateQueries({ queryKey: ['models'] })
          // Main can't open the turn's session without Claude Code.
          if (event.value._tag === 'TurnFailed')
            void queryClient.invalidateQueries({ queryKey: ['claude-code'] })
          if (event.value._tag === 'TurnChanged')
            pushTurn(event.value.dojoId, { seq: event.value.seq, turn: event.value.turn })
          // Every other Dojo's tutor keeps working, and its turn, phase and name show in the
          // switcher. Only the open Dojo starts or finishes a lesson, whose mutations reload the list.
          if (key === null || event.value.dojoId !== dojoId) {
            if (event.value._tag === 'TurnChanged') syncTurn()
            else if (movesListing(event.value))
              void queryClient.invalidateQueries({ queryKey: ['dojos'] })
            return
          }
          // A file is no part of the conversation: its views read it again.
          if (event.value._tag === 'DojoFileChanged') {
            for (const queryKey of keysOf(dojoId, event.value.file))
              void queryClient.invalidateQueries({ queryKey })
            return
          }
          if (event.value._tag === 'LessonProposed') {
            void queryClient.invalidateQueries({ queryKey: ['lessons', dojoId] })
            return
          }
          // Publishing and feedback move the phase, which the Dojo list carries.
          if (event.value._tag === 'LessonPublished' || event.value._tag === 'FeedbackGiven') {
            for (const queryKey of [['lessons', dojoId], ['lesson', dojoId], ['dojos']])
              void queryClient.invalidateQueries({ queryKey })
            return
          }
          // A draft is no part of the conversation either: the tutor's Write streams it.
          if (event.value._tag === 'DraftUpdated' || event.value._tag === 'DraftDropped') {
            const { number } = event.value
            queryClient.setQueryData<LessonDraft | null>(
              ['draft', dojoId, number],
              event.value._tag === 'DraftUpdated'
                ? { number, title: event.value.title, blocks: event.value.blocks }
                : null,
            )
            return
          }
          pending.push(event.value)
          // Deltas come many per second, so they wait for the next frame.
          if (event.value._tag !== 'TutorTextDelta') flush(key)
          else if (frame === null) frame = requestAnimationFrame(() => flush(key))
        }),
      ),
    )

    const unsubscribeCache = queryClient.getQueryCache().subscribe((cacheEvent) => {
      if (cacheEvent.type !== 'updated') return
      const hash = cacheEvent.query.queryHash
      // Events that came while the snapshot was in flight apply once it lands.
      const transcript = key !== null && hash === hashOf(key)
      if (transcript && pending.length > 0) flush(key)
      if (transcript || hash === hashOf(['dojos'])) syncTurn()
    })

    return () => {
      unsubscribeEvents()
      unsubscribeCache()
      if (frame !== null) cancelAnimationFrame(frame)
    }
  }, [dojoId, runtime, queryClient])
}

const decodeDojoEvent = Schema.decodeUnknownOption(Api.DojoEventDto)

type PushedTurn = { readonly seq: Seq; readonly turn: Turn }

// The mission names the Dojo, so the list reads it again too.
function keysOf(dojoId: DojoId, file: Api.DojoFile): ReadonlyArray<ReadonlyArray<string>> {
  switch (file) {
    case 'mission':
      return [['mission', dojoId], ['dojos']]
    case 'resources':
      return [['resources', dojoId]]
    // A finished lesson counts the records that name it.
    case 'learning-records':
      return [
        ['learning-records', dojoId],
        ['lesson', dojoId],
      ]
    case 'references':
      return [['references', dojoId]]
  }
}

function hashOf(key: ReadonlyArray<string>): string {
  return JSON.stringify(key)
}

// Publishing and feedback move the phase, and the mission names the Dojo. A proposal doesn't:
// the phase stays planning until the lesson is published.
function movesListing(event: Api.DojoEventDto): boolean {
  return (
    event._tag === 'LessonPublished' ||
    event._tag === 'FeedbackGiven' ||
    (event._tag === 'DojoFileChanged' && event.file === 'mission')
  )
}
