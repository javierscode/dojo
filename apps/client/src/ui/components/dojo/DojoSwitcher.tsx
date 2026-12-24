import { Popover, PopoverContent, PopoverTrigger } from '@dojo/ui/components/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@dojo/ui/components/tooltip'
import { cn } from '@dojo/ui/lib/utils'
import { useNavigate } from '@tanstack/react-router'
import { ChevronsUpDownIcon, PlusIcon } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'

import { useSetSettingsPanel } from '@/application/contexts/settings/settings-panel.context'
import { useDojos } from '@/application/queries/dojo/use-dojos.query'
import type { Dojo } from '@/domain/entities/dojo.entity'
import { toggle } from '@/domain/states/settings-panel.state'
import { isShortcut } from '@/ui/lib/shortcut'

import { DojoSwitcherMenu } from './DojoSwitcherMenu'
import { Monogram } from './Monogram'
import { SwitcherBadge } from './SwitcherBadge'

export type DojoSwitcherProps = {
  /** The open Dojo; null at the launcher, where New Dojo takes its place. */
  dojo: Dojo | null
  /** What a menu row shows in place of its phase while hovered. */
  rowAction?: ((dojo: Dojo) => ReactNode) | undefined
}

/** The open Dojo, or New Dojo, as the sidebar's title, which opens the menu to switch Dojos. */
export function DojoSwitcher({ dojo, rowAction }: DojoSwitcherProps) {
  const [open, setOpen] = useState(false)
  const popup = useRef<HTMLDivElement>(null)
  const badge = useRef<HTMLSpanElement>(null)
  const { data: dojos = [] } = useDojos()
  const navigate = useNavigate()
  const setSettingsPanel = useSetSettingsPanel()
  const newDojo = () => {
    setOpen(false)
    void navigate({ to: '/' })
  }
  useNewDojoShortcut()
  const waiting = dojos.filter(
    (other) => other.id !== dojo?.id && !other.archived && other.turn === 'learner',
  ).length
  return (
    <div className='border-b border-sidebar-border px-3 pb-3'>
      <div className='relative'>
        <Popover
          open={open}
          onOpenChange={(next, details) => {
            // The badge sits outside the trigger, and its own click closes the menu.
            if (details.reason === 'outside-press' && isWithin(badge.current, details.event)) return
            // The Settings panel under the menu closes on an Esc nobody claimed.
            if (details.reason === 'escape-key') details.event.preventDefault()
            setOpen(next)
          }}
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <PopoverTrigger className='flex w-full items-center gap-3 rounded-lg p-2 text-left hover:bg-sidebar-accent/60 aria-expanded:bg-sidebar-accent/60' />
              }
            >
              {dojo === null ? <NewDojoFace /> : <DojoFace dojo={dojo} />}
              <ChevronsUpDownIcon
                aria-hidden='true'
                className='size-3.5 flex-none text-muted-foreground'
              />
            </TooltipTrigger>
            <TooltipContent side='bottom'>Switch Dojo</TooltipContent>
          </Tooltip>
          <PopoverContent
            ref={popup}
            // A row focused within shows its action in place of its phase, so a click that opens the
            // menu focuses the menu itself; the keyboard still lands on the first row.
            initialFocus={(openType) => (openType === 'keyboard' ? true : popup.current)}
            aria-label='Dojos'
            side='bottom'
            align='start'
            className='w-[300px] gap-0 rounded-xl p-1.5'
          >
            <DojoSwitcherMenu
              dojos={dojos}
              current={dojo?.id ?? null}
              rowAction={rowAction}
              onPick={() => setOpen(false)}
              onNewDojo={newDojo}
              onSettings={() => {
                setOpen(false)
                setSettingsPanel(toggle)
              }}
            />
          </PopoverContent>
        </Popover>
        <SwitcherBadge ref={badge} waiting={waiting} onClick={() => setOpen((shown) => !shown)} />
      </div>
    </div>
  )
}

function isWithin(element: HTMLElement | null, event: Event): boolean {
  return element !== null && event.target instanceof Node && element.contains(event.target)
}

function DojoFace({ dojo }: { dojo: Dojo }) {
  return (
    <>
      <Monogram id={dojo.id} name={dojo.name} className='size-8 rounded-lg text-[15px]' />
      <span className={cn('line-clamp-3 min-w-0 flex-1', TITLE)}>{dojo.name}</span>
    </>
  )
}

function NewDojoFace() {
  return (
    <>
      <span className='grid size-8 flex-none place-items-center rounded-lg bg-muted text-muted-foreground'>
        <PlusIcon aria-hidden='true' className='size-4' />
      </span>
      <span className='min-w-0 flex-1'>
        <span className={cn('block', TITLE)}>New Dojo</span>
        <span className='mt-0.5 block text-xs text-muted-foreground'>Pick a topic to start</span>
      </span>
    </>
  )
}

const TITLE = 'text-[15px] leading-tight font-semibold tracking-[-0.01em]'

// No app menu item owns ⌘N, so the renderer sees the key.
function useNewDojoShortcut() {
  const navigate = useNavigate()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isShortcut(event, 'n') || !event.metaKey || event.ctrlKey || event.altKey) return
      if (event.shiftKey) return
      event.preventDefault()
      if (!event.repeat) void navigate({ to: '/' })
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [navigate])
}
