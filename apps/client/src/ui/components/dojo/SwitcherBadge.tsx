import { Tooltip, TooltipContent, TooltipTrigger } from '@dojo/ui/components/tooltip'
import type { Ref } from 'react'

export type SwitcherBadgeProps = {
  ref: Ref<HTMLSpanElement>
  waiting: number
  /** It covers part of the switcher, so a click on it does what the switcher does. */
  onClick: () => void
}

/**
 * The badge on the switcher's monogram: how many other Dojos wait on the learner; nothing when none
 * do.
 */
export function SwitcherBadge({ ref, waiting, onClick }: SwitcherBadgeProps) {
  if (waiting === 0) return null
  const label =
    waiting === 1 ? '1 other Dojo is waiting for you' : `${waiting} other Dojos are waiting for you`
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span
            ref={ref}
            role='status'
            aria-label={label}
            onClick={onClick}
            className='absolute top-1/2 left-7 -mt-[22px] grid h-[18px] min-w-[18px] cursor-pointer place-items-center rounded-full bg-[color-mix(in_srgb,var(--primary)_12%,var(--sidebar))] px-[5px] text-[11px] font-semibold text-primary tabular-nums'
          />
        }
      >
        {waiting}
      </TooltipTrigger>
      <TooltipContent side='right'>{label}</TooltipContent>
    </Tooltip>
  )
}
