import type { DojoId } from '@dojo/api-schema'
import { cn } from '@dojo/ui/lib/utils'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'

import { useDraft } from '@/application/queries/lesson/use-draft.query'
import type { Dojo } from '@/domain/entities/dojo.entity'
import type { LessonSummary } from '@/domain/entities/lesson-summary.entity'

import { DojoRowAction } from './DojoRowAction'
import { DojoSwitcher } from './DojoSwitcher'

/** Which of the Dojo's files exist, so their views can open; records and references are counted. */
export type DojoViews = {
  mission: boolean
  resources: boolean
  learningRecords: number
  references: number
}

export type DojoSidebarProps = {
  dojo: Dojo
  views: DojoViews
  lessons: ReadonlyArray<LessonSummary>
}

/**
 * The open Dojo as the title, then its views, dimmed until their file exists, and its lessons, with
 * the one the session is about in full strength among quieter rows.
 */
export function DojoSidebar({ dojo, views, lessons }: DojoSidebarProps) {
  const lessonsId = useId()
  const newest = Math.max(0, ...lessons.map((lesson) => lesson.number))
  return (
    <>
      <DojoSwitcher
        dojo={dojo}
        rowAction={(row) => <DojoRowAction dojo={row} current={dojo.id} />}
      />
      <div className='space-y-6 p-3'>
        <ul aria-label='This Dojo' className='space-y-0.5'>
          <ViewLink to='/dojos/$dojoId/' dojoId={dojo.id} ready label='Overview' />
          <ViewLink
            to='/dojos/$dojoId/mission/'
            dojoId={dojo.id}
            ready={views.mission}
            label='Mission'
          />
          <ViewLink
            to='/dojos/$dojoId/resources/'
            dojoId={dojo.id}
            ready={views.resources}
            label='Resources'
          />
          <ViewLink
            to='/dojos/$dojoId/records/'
            dojoId={dojo.id}
            ready={views.learningRecords > 0}
            label='Learning records'
            count={views.learningRecords}
          />
          <ViewLink
            to='/dojos/$dojoId/references/'
            dojoId={dojo.id}
            ready={views.references > 0}
            label='References'
            count={views.references}
          />
        </ul>
        <div>
          <div id={lessonsId} className='flex h-8 items-center px-2 text-[13px] font-semibold'>
            Lessons
          </div>
          <ul aria-labelledby={lessonsId} className='space-y-0.5'>
            {lessons.length === 0 ? (
              <li className='px-2 py-1 text-[13px] text-muted-foreground'>None yet</li>
            ) : (
              lessons.map((lesson) => (
                <LessonItem
                  key={lesson.number}
                  dojoId={dojo.id}
                  lesson={lesson}
                  // A ready Dojo has finished its newest lesson and not started the next.
                  current={lesson.number === newest && dojo.phase !== 'ready'}
                />
              ))
            )}
          </ul>
        </div>
      </div>
    </>
  )
}

type LessonItemProps = { dojoId: DojoId; lesson: LessonSummary; current: boolean }

// A lesson the tutor is writing shows its draft's title.
function LessonItem({ dojoId, lesson, current }: LessonItemProps) {
  const { data: draft } = useDraft(dojoId, lesson.number)
  const title =
    lesson.status === 'published'
      ? lesson.title
      : lesson.status === 'proposed' && draft != null
        ? draft.title
        : 'Being agreed'
  return (
    <li>
      <Link
        to='/dojos/$dojoId/lessons/$number/'
        params={{ dojoId, number: String(lesson.number) }}
        className={ITEM}
        activeProps={{ className: ACTIVE }}
        inactiveProps={{ className: current ? CURRENT : QUIET }}
      >
        <span className='w-4 flex-none text-muted-foreground tabular-nums'>{lesson.number}</span>
        <span className='truncate'>{title}</span>
      </Link>
    </li>
  )
}

type ViewLinkProps = {
  to:
    | '/dojos/$dojoId/'
    | '/dojos/$dojoId/mission/'
    | '/dojos/$dojoId/resources/'
    | '/dojos/$dojoId/records/'
    | '/dojos/$dojoId/references/'
  dojoId: DojoId
  ready: boolean
  label: string
  count?: number
}

const ITEM = 'flex h-8 w-full items-center gap-2 rounded-md px-2 text-[13px]'
const ACTIVE = 'bg-sidebar-accent font-medium'
const CURRENT = 'font-medium hover:bg-sidebar-accent/60'
const QUIET = 'text-sidebar-foreground/65 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground'

function ViewLink({ to, dojoId, ready, label, count }: ViewLinkProps) {
  const content =
    count === undefined || count === 0 ? (
      label
    ) : (
      <>
        <span>{label}</span>
        <span className='ml-auto text-xs text-muted-foreground tabular-nums'>{count}</span>
      </>
    )
  return (
    <li>
      {ready ? (
        <Link
          to={to}
          params={{ dojoId }}
          activeOptions={{ exact: true }}
          className={ITEM}
          activeProps={{ className: ACTIVE }}
          inactiveProps={{ className: QUIET }}
        >
          {content}
        </Link>
      ) : (
        // A link with no target yet: still named and listed, but not focusable or followed.
        <a role='link' aria-disabled='true' className={cn(ITEM, 'text-sidebar-foreground/35')}>
          {content}
        </a>
      )}
    </li>
  )
}
