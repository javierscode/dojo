import { DojoId, type LessonNumber } from '@dojo/api-schema'
import { createFileRoute, Outlet, useLocation, useMatch, useNavigate } from '@tanstack/react-router'
import * as Schema from 'effect/Schema'
import { HistoryIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useState } from 'react'
import { SelectiveProvider } from 'react-selective-context'

import {
  ChatColumnContext,
  useChatColumn,
  useSetChatColumn,
} from '@/application/contexts/chat/chat-column.context'
import { PendingPassagesContext } from '@/application/contexts/chat/pending-passages.context'
import {
  MissionArrivalContext,
  useMissionArrival,
  useSetMissionArrival,
} from '@/application/contexts/dojo/mission-arrival.context'
import { useLayout, useSetLayout } from '@/application/contexts/layout/layout.context'
import { useSettingsPanel } from '@/application/contexts/settings/settings-panel.context'
import { useDojo } from '@/application/queries/dojo/use-dojo.query'
import { useLearningRecords } from '@/application/queries/files/use-learning-records.query'
import { useMission } from '@/application/queries/files/use-mission.query'
import { useReferences } from '@/application/queries/files/use-references.query'
import { useResources } from '@/application/queries/files/use-resources.query'
import { useLesson } from '@/application/queries/lesson/use-lesson.query'
import { useLessons } from '@/application/queries/lesson/use-lessons.query'
import { useTranscript } from '@/application/queries/session/use-transcript.query'
import { useDojoEvents } from '@/application/subscriptions/session/use-dojo-events.subscription'
import type { Dojo } from '@/domain/entities/dojo.entity'
import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'
import { initialChatColumn, navigated, showsLiveOn } from '@/domain/states/chat-column.state'
import { showChat } from '@/domain/states/layout.state'
import { noPendingPassages } from '@/domain/states/pending-passages.state'
import { initialUnseenTurn, watched } from '@/domain/states/unseen-turn.state'
import { type ClosedSession, TutorChat } from '@/ui/components/chat/TutorChat'
import { DojoSidebar } from '@/ui/components/dojo/DojoSidebar'
import { DojoStatus } from '@/ui/components/dojo/DojoStatus'
import { AppShell } from '@/ui/components/shell/AppShell'

export const Route = createFileRoute('/dojos/$dojoId')({
  component: DojoLayout,
})

function DojoLayout() {
  return (
    <SelectiveProvider context={MissionArrivalContext} initialState={null}>
      <SelectiveProvider context={PendingPassagesContext} initialState={noPendingPassages}>
        <SelectiveProvider context={ChatColumnContext} initialState={initialChatColumn}>
          <DojoFrame />
        </SelectiveProvider>
      </SelectiveProvider>
    </SelectiveProvider>
  )
}

// The interview fills the centre until the tutor first saves a valid mission; from then on the
// chat column holds it and the centre shows the Dojo's views, even if a later mission breaks.
function DojoFrame() {
  const { dojoId } = Route.useParams()
  // An id that fails to decode is a Dojo that doesn't exist.
  const id = Schema.is(DojoId)(dojoId) ? dojoId : null
  useDojoEvents(id)
  const { data: dojo } = useDojo(id)
  const { data: mission, isPending } = useMission(id)
  const { data: resources } = useResources(id)
  const { data: records } = useLearningRecords(id)
  const { data: references } = useReferences(id)
  const { data: lessons = [] } = useLessons(id)
  const leaving = useMoveOnArrival(id, dojo?.missionSaved)
  const closed = useClosedSession(id, lessons)
  const onOverview = useMatch({ from: '/dojos/$dojoId/', shouldThrow: false }) !== undefined
  // The other views open from the sidebar during the interview, so only the Overview waits for it.
  const interview = onOverview && dojo != null && (!dojo.missionSaved || leaving)
  const chatUnseen = useUnseenTurn(id, interview)
  if (dojo === null) {
    return (
      <AppShell sidebar={null}>
        <p className='grid h-full place-items-center text-sm text-muted-foreground'>
          This Dojo doesn't exist.
        </p>
      </AppShell>
    )
  }
  const sidebar =
    dojo === undefined ? null : (
      <DojoSidebar
        dojo={dojo}
        views={{
          mission: mission !== undefined && mission.kind !== 'missing',
          resources: resources !== undefined && resources.kind !== 'missing',
          learningRecords: records?.length ?? 0,
          references: references?.length ?? 0,
        }}
        lessons={lessons}
      />
    )
  if (dojo === undefined || (isPending && id !== null))
    return <AppShell sidebar={sidebar}>{null}</AppShell>
  if (interview) {
    return (
      <AppShell sidebar={sidebar}>
        <TutorChat dojo={dojo} placement='centre' leaving={leaving} />
      </AppShell>
    )
  }
  return (
    <AppShell
      sidebar={sidebar}
      chatHeader={<ChatHeader dojo={dojo} closed={closed} />}
      chatUnseen={chatUnseen}
      chat={<TutorChat dojo={dojo} placement='column' closed={closed} />}
    >
      <Outlet />
    </AppShell>
  )
}

function ChatHeader({ dojo, closed }: { dojo: Dojo; closed: ClosedLessonSession | null }) {
  // The list can be refetched behind a pushed TurnChanged; the transcript holds the newer turn.
  const turn = useTranscript(dojo.id).data?.turn ?? dojo.turn
  if (closed !== null)
    return (
      <>
        <span className='flex min-w-0 items-center gap-2 text-sm font-medium'>
          <HistoryIcon aria-hidden='true' className='size-4 flex-none text-muted-foreground' />
          <span className='truncate'>Lesson {closed.number} conversation</span>
        </span>
        <span className='rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground'>
          Read-only
        </span>
      </>
    )
  return (
    <>
      <span className='truncate text-sm font-medium'>Tutor</span>
      <span aria-hidden='true' className='h-4 flex-none border-l' />
      <DojoStatus phase={dojo.phase} turn={turn} />
    </>
  )
}

// Settings covers the chat, while the interview holds the centre whatever the sides show.
function useUnseenTurn(id: DojoId | null, interview: boolean): boolean {
  const turn = useTranscript(id).data?.turn
  const chatShown = useLayout((layout) => layout.chat === 'shown')
  const settingsOpen = useSettingsPanel((panel) => panel.status === 'open')
  const [state, setState] = useState(initialUnseenTurn)
  const inSight = interview || (chatShown && !settingsOpen)
  const next = watched({ dojoId: id, turn, inSight })(state)
  if (next !== state) setState(next)
  return next.status === 'unseen'
}

type ClosedLessonSession = ClosedSession & { readonly number: LessonNumber }

// The chat follows the centre: a closed lesson shows its session, and every other page the live
// one, as does a closed lesson's page once the learner summons the live session there. The live
// lesson is the newest, agreed or not.
function useClosedSession(
  id: DojoId | null,
  lessons: ReadonlyArray<LessonSummary>,
): ClosedLessonSession | null {
  const navigate = useNavigate()
  const page = useLocation({ select: (location) => location.pathname })
  const setChatColumn = useSetChatColumn()
  const summonedHere = useChatColumn((column) => showsLiveOn(column, page))
  useEffect(() => setChatColumn(navigated(page)), [page, setChatColumn])
  const match = useMatch({ from: '/dojos/$dojoId/lessons/$number', shouldThrow: false })
  const liveNumber = Math.max(0, ...lessons.map((lesson) => lesson.number))
  const centre = lessons.find(
    (lesson) => String(lesson.number) === match?.params.number && lesson.status === 'published',
  )
  const { data: lesson } = useLesson(id, centre?.number ?? null)
  if (id === null || lesson === undefined || !lesson.closed || summonedHere) return null
  return {
    number: lesson.number,
    sessionId: lesson.sessionId,
    liveNumber,
    onBack: () =>
      void navigate({
        to: '/dojos/$dojoId/lessons/$number/',
        params: { dojoId: id, number: String(liveNumber) },
      }),
  }
}

/** How long the interview takes to slide out of the centre, matched by `TutorChat`'s exit. */
const EXIT_MS = 180

type Move = { readonly id: DojoId; readonly motion: boolean }

// Only a mission seen unsaved, then saved, on the same Dojo plays the move; a Dojo opened with
// its mission already saved just opens on the Overview. It's caught while rendering, so the
// interview stays mounted in the centre for its exit instead of the columns showing first.
function useMoveOnArrival(id: DojoId | null, saved: boolean | undefined): boolean {
  const setArrival = useSetMissionArrival()
  const setLayout = useSetLayout()
  const [seen, setSeen] = useState({ id, saved })
  const [move, setMove] = useState<Move | null>(null)
  if (seen.id !== id || seen.saved !== saved) {
    setSeen({ id, saved })
    const arrived = id !== null && saved === true && seen.id === id && seen.saved === false
    const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    setMove(arrived ? { id, motion } : null)
  }
  useLayoutEffect(() => {
    if (move === null) return
    // The conversation goes to the chat column, so a column hidden in another Dojo opens.
    setLayout(showChat)
    if (!move.motion) return
    setArrival(move.id)
    const exited = setTimeout(() => setMove(null), EXIT_MS)
    return () => clearTimeout(exited)
  }, [move, setArrival, setLayout])
  useClearArrivalAway(id)
  return move !== null && move.motion && move.id === id
}

// The Overview replays the move while the arrival is set, so it ends once the learner is
// elsewhere. A cleanup on the Overview's unmount would run under StrictMode's mount check too.
function useClearArrivalAway(id: DojoId | null) {
  const setArrival = useSetMissionArrival()
  const arrival = useMissionArrival((arrival) => arrival)
  const onOverview = useMatch({ from: '/dojos/$dojoId/', shouldThrow: false }) !== undefined
  useEffect(() => {
    if (arrival !== null && (arrival !== id || !onOverview)) setArrival(null)
  }, [arrival, id, onOverview, setArrival])
}
