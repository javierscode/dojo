import { Kbd } from '@dojo/ui/components/kbd'
import { Tooltip, TooltipContent, TooltipTrigger } from '@dojo/ui/components/tooltip'
import { cn } from '@dojo/ui/lib/utils'
import { useNavigate } from '@tanstack/react-router'
import { ArrowUpIcon } from 'lucide-react'
import { useId, useState } from 'react'

import { useSettingsPanel } from '@/application/contexts/settings/settings-panel.context'
import { useCreateDojoForm } from '@/application/forms/dojo/use-create-dojo.form'
import { useClaudeCode } from '@/application/queries/connection/use-claude-code.query'
import { useConnection } from '@/application/queries/connection/use-connection.query'
import { useModels } from '@/application/queries/connection/use-models.query'
import { useDojos } from '@/application/queries/dojo/use-dojos.query'
import { ModelChip } from '@/ui/components/chat/ModelChip'
import type { ModelChoice } from '@/ui/components/chat/ModelMenu'
import { ClaudeCodeNotice } from '@/ui/components/shared/ClaudeCodeNotice'

export function Launcher() {
  const headingId = useId()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  const { data: connection } = useConnection()
  const { data: firstDojo } = useDojos((dojos) => dojos.length === 0)
  const firstRun = useSettingsPanel(
    (panel) => panel.status === 'open' && panel.mode === 'first-run',
  )
  const settingsOpen = useSettingsPanel((panel) => panel.status === 'open')
  const withoutClaudeCode = useClaudeCode().data?.ready === false
  // Locked until the connection is known, so the box never takes input before Claude is connected,
  // and through the first run, which only Continue ends.
  const unconnected = connection === undefined || connection.inUse === null || firstRun
  const locked = unconnected || withoutClaudeCode
  const { data: models = [] } = useModels()
  // Until the learner picks, the chip shows Claude's first model at Default.
  const [picked, setPicked] = useState<ModelChoice | null>(null)
  const choice = picked ?? { model: models[0]?.id ?? null, effort: null }
  const form = useCreateDojoForm({
    choice,
    onCreated: (dojo) => void navigate({ to: '/dojos/$dojoId/', params: { dojoId: dojo.id } }),
    onFailed: () => setFailed(true),
  })

  return (
    <div className='grid min-h-full place-items-center px-10 py-16'>
      <div className='w-full max-w-[600px]'>
        <DojoMark />
        <h1 id={headingId} className='mt-5 mb-2 font-serif text-[34px] leading-tight'>
          What do you want to learn?
        </h1>
        {firstDojo === true ? (
          <p className='text-[15px] text-muted-foreground'>
            Each Dojo is one topic you learn with a tutor.
          </p>
        ) : null}
        <p className='mb-6 text-[15px] text-muted-foreground'>
          Say it in your own words, in any language. Your tutor starts by asking what you want it
          for.
        </p>
        {/* An open Settings panel says it too. */}
        {settingsOpen ? null : <ClaudeCodeNotice className='mb-4' />}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            setFailed(false)
            void form.handleSubmit()
          }}
          className={cn('rounded-xl border border-input bg-card shadow-sm', locked && 'opacity-60')}
        >
          <form.Field name='topic'>
            {(field) => (
              <textarea
                rows={3}
                aria-labelledby={headingId}
                disabled={locked}
                placeholder={
                  unconnected
                    ? 'Connect Claude first'
                    : withoutClaudeCode
                      ? 'Get Claude Code ready first'
                      : 'A topic, a skill or a question'
                }
                value={field.state.value}
                onChange={(event) => field.handleChange(event.target.value)}
                onBlur={field.handleBlur}
                onKeyDown={(event) => {
                  // ⇧↵ keeps its new line, and ↵ while an IME composes only confirms the text.
                  if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing)
                    return
                  event.preventDefault()
                  if (event.altKey) {
                    // The browser adds no line on ⌥↵. Unlike setting the value, this deprecated
                    // command keeps ⌘Z working.
                    document.execCommand('insertLineBreak')
                    // The command leaves the cursor out of view; taking the focus again scrolls to it.
                    event.currentTarget.blur()
                    event.currentTarget.focus()
                    return
                  }
                  event.currentTarget.form?.requestSubmit()
                }}
                className='block w-full resize-none border-0 bg-transparent px-4 pt-4 pb-1 text-base outline-none disabled:cursor-not-allowed'
              />
            )}
          </form.Field>
          <div className='flex items-center justify-between px-2.5 pb-2.5'>
            <div>
              {locked ? (
                <NoModelChip
                  hint={
                    unconnected
                      ? 'Connect Claude to choose a model'
                      : 'Get Claude Code ready to choose a model'
                  }
                />
              ) : (
                <ModelChip
                  models={models}
                  model={choice.model}
                  effort={choice.effort}
                  working={false}
                  onChange={setPicked}
                />
              )}
            </div>
            <form.Subscribe selector={(state) => !state.canSubmit || state.isSubmitting}>
              {(cannotStart) => <StartButton disabled={locked || cannotStart} />}
            </form.Subscribe>
          </div>
        </form>
        {failed && !withoutClaudeCode ? (
          <p role='alert' className='mt-3 text-sm text-destructive'>
            Dojo couldn't start this one. Try again.
          </p>
        ) : null}
      </div>
    </div>
  )
}

function StartButton({ disabled }: { disabled: boolean }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type='submit'
            aria-label='Start'
            disabled={disabled}
            className='grid size-8 place-items-center rounded-full bg-primary text-primary-foreground disabled:opacity-30'
          />
        }
      >
        <ArrowUpIcon className='size-4' />
      </TooltipTrigger>
      <TooltipContent side='bottom'>
        Start
        <Kbd>↵</Kbd>
      </TooltipContent>
    </Tooltip>
  )
}

function NoModelChip({ hint }: { hint: string }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <span className='inline-flex h-7 items-center gap-1.5 px-2 text-xs text-muted-foreground/60' />
        }
      >
        <span className='size-2 rounded-full bg-muted-foreground/40' />
        No model yet
      </TooltipTrigger>
      <TooltipContent side='bottom'>{hint}</TooltipContent>
    </Tooltip>
  )
}

// The same drawing as assets/icon.svg. Its colours are fixed, so it matches the Dock in both themes.
function DojoMark() {
  const gradientId = useId()
  return (
    <svg width='48' height='48' viewBox='0 0 512 512' aria-hidden='true'>
      <linearGradient id={gradientId} x2='0' y2='1'>
        <stop stopColor='#796ae5' />
        <stop offset='1' stopColor='#5138b7' />
      </linearGradient>
      <rect width='512' height='512' rx='115' fill={`url(#${gradientId})`} />
      <g fill='#fcfaf6'>
        <rect x='86' y='86' width='222' height='104' rx='15' />
        <rect x='322' y='86' width='104' height='222' rx='15' />
        <rect x='204' y='322' width='222' height='104' rx='15' />
        <rect x='86' y='204' width='104' height='222' rx='15' />
      </g>
      <rect x='204' y='204' width='104' height='104' rx='15' fill='#f3bd5c' />
    </svg>
  )
}
