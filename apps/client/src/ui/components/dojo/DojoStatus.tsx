import type { Phase, Turn } from '@dojo/api-schema'
import { cn } from '@dojo/ui/lib/utils'

import { TurnMarker } from './TurnMarker'

export type DojoStatusProps = { phase: Phase; turn: Turn }

/** The phase, then whose turn it is, on one line. */
export function DojoStatus({ phase, turn }: DojoStatusProps) {
  return (
    <span className='inline-flex flex-none items-center gap-2.5 text-[13px]'>
      <span className='text-muted-foreground'>{PHASE_NAMES[phase]}</span>
      <span
        className={cn(
          'inline-flex items-center gap-1.5',
          turn === 'tutor' ? 'text-muted-foreground' : 'font-medium text-primary',
        )}
      >
        <TurnMarker turn={turn} />
        {turn === 'tutor' ? 'Tutor is working' : 'Your turn'}
      </span>
    </span>
  )
}

export const PHASE_NAMES: Record<Phase, string> = {
  planning: 'Planning',
  studying: 'Studying',
  reviewing: 'Reviewing',
  ready: 'Ready',
}
