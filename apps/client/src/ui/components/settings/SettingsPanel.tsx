import type * as Api from '@dojo/api-schema'
import { Button } from '@dojo/ui/components/button'
import { RadioGroup } from '@dojo/ui/components/radio-group'
import { Tooltip, TooltipContent, TooltipTrigger } from '@dojo/ui/components/tooltip'
import { cn } from '@dojo/ui/lib/utils'
import { useIsMutating, type DefaultError } from '@tanstack/react-query'
import { CircleCheckIcon, KeyRoundIcon, TerminalIcon, XIcon } from 'lucide-react'
import { useEffect, useId, useState } from 'react'

import { useSetSettingsPanel } from '@/application/contexts/settings/settings-panel.context'
import { useApplyConnection } from '@/application/mutations/connection/use-apply-connection.mutation'
import { useCheckClaudeCodeLogin } from '@/application/mutations/connection/use-check-claude-code-login.mutation'
import { useClaudeCode } from '@/application/queries/connection/use-claude-code.query'
import { useConnection } from '@/application/queries/connection/use-connection.query'
import {
  canContinue,
  checkFailed,
  checkPassed,
  initialConnectionCheck,
} from '@/domain/states/connection-check.state'
import {
  close,
  finishFirstRun,
  checkPassed as closeOnceReconnected,
  type SettingsPanelMode,
} from '@/domain/states/settings-panel.state'
import { ClaudeCodeNotice } from '@/ui/components/shared/ClaudeCodeNotice'
import { ConnectionMethodName } from '@/ui/components/shared/ConnectionMethodName'

import { ApiKeyCard } from './ApiKeyCard'
import { ClaudeCodeLoginCard } from './ClaudeCodeLoginCard'
import { ConnectionCard } from './ConnectionCard'

export type SettingsPanelProps = {
  mode: SettingsPanelMode
}

export function SettingsPanel({ mode }: SettingsPanelProps) {
  const headingId = useId()
  const setPanel = useSetSettingsPanel()
  const connection = useConnection().data
  const inUse = connection?.inUse ?? null
  // Every tutor runs on Claude Code, so without it no method can be checked or used.
  const blocked = useClaudeCode().data?.ready === false
  // The first run preselects nothing; later the panel opens on the connection in use.
  const [selected, setSelected] = useState<Api.ConnectionMethod | null>(
    mode === 'first-run' ? null : inUse,
  )
  const [check, setCheck] = useState(initialConnectionCheck)
  const applyConnection = useApplyConnection()
  const checkClaudeCodeLogin = useCheckClaudeCodeLogin()
  // Each check puts its method in use when it answers, so while one is in flight the method stays
  // fixed: otherwise the last check to answer would win, not the last method chosen.
  const checking = useIsMutating({ mutationKey: ['connection'] }) > 0
  const copy = COPY[mode]
  useCloseOnEscape()

  const passed = (method: Api.ConnectionMethod) => {
    setCheck(checkPassed(method, { mode, inUse }))
    setPanel(closeOnceReconnected)
  }
  // A reconnect opens on why the connection in use stopped working, until a check runs.
  const problem = mode === 'reconnect' && check.status === 'unchecked' ? inUse : null
  const failed = (method: Api.ConnectionMethod) => (error: DefaultError) => {
    switch (error._tag) {
      case 'InvalidApiKeyException':
        return setCheck(checkFailed(method, 'invalid-key'))
      case 'InfrastructureException':
        return setCheck(checkFailed(method, 'unreachable'))
      // The notice says why. The method's own check never ran, so choosing it again runs it.
      case 'ClaudeCodeUnavailableException':
        return setSelected(mode === 'first-run' ? null : inUse)
      case 'NoApiKeyException':
        return undefined
    }
  }

  // Main applies the login unchecked, so it goes in use only once this check has found it.
  const lookForClaudeCodeLogin = () =>
    checkClaudeCodeLogin.mutate(undefined, {
      onSuccess: (found) =>
        found
          ? applyConnection.mutate('claude-code', {
              onSuccess: () => passed('claude-code'),
              onError: failed('claude-code'),
            })
          : setCheck(checkFailed('claude-code', 'no-login')),
      onError: failed('claude-code'),
    })

  const select = (method: Api.ConnectionMethod) => {
    setSelected(method)
    if (method === 'claude-code') return lookForClaudeCodeLogin()
    // A stored key is checked again before it goes back in use, so choosing the card is enough.
    if (method === 'api-key' && connection?.hasApiKey === true && inUse !== 'api-key') {
      applyConnection.mutate(method, { onSuccess: () => passed(method), onError: failed(method) })
    }
  }

  return (
    <section
      aria-labelledby={headingId}
      className='flex h-full w-[400px] animate-in flex-col border-l bg-popover duration-250 ease-out fade-in-0 slide-in-from-right-6 motion-reduce:animate-none'
    >
      <div className='flex h-[52px] shrink-0 items-center justify-between px-5 [-webkit-app-region:drag]'>
        <span className='text-sm font-medium'>Settings</span>
        {mode === 'settings' ? (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  variant='ghost'
                  size='icon-sm'
                  aria-label='Close'
                  onClick={() => setPanel(close)}
                  className='-mr-1.5 text-muted-foreground [-webkit-app-region:no-drag]'
                />
              }
            >
              <XIcon />
            </TooltipTrigger>
            <TooltipContent side='bottom'>Close (Esc or ⌘,)</TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      <div className='min-h-0 flex-1 overflow-auto px-5 pt-2 pb-5'>
        <h2 id={headingId} className='text-[17px] font-semibold'>
          {copy.title}
        </h2>
        <p className='mt-1 mb-5 text-sm text-muted-foreground'>{copy.description}</p>
        <ClaudeCodeNotice className='mb-5' />
        <RadioGroup
          aria-label='How your tutor connects to Claude'
          value={selected}
          onValueChange={(method: Api.ConnectionMethod) => select(method)}
          disabled={checking || blocked}
          className={cn('gap-2.5', blocked && 'opacity-60')}
        >
          <ConnectionCard
            method='claude-code'
            icon={<TerminalIcon />}
            title='Claude Code login'
            description='Use the account you signed in to Claude Code with on this Mac.'
            inUse={mode !== 'first-run' && inUse === 'claude-code'}
            selected={selected === 'claude-code'}
          >
            {blocked ? undefined : (
              <ClaudeCodeLoginCard
                check={check}
                expired={problem === 'claude-code'}
                checking={
                  checkClaudeCodeLogin.isPending ||
                  (applyConnection.isPending && applyConnection.variables === 'claude-code')
                }
                onCheckAgain={lookForClaudeCodeLogin}
              />
            )}
          </ConnectionCard>
          <ConnectionCard
            method='api-key'
            icon={<KeyRoundIcon />}
            title='API key'
            description='Pay as you go with a key from the Anthropic Console.'
            inUse={mode !== 'first-run' && inUse === 'api-key'}
            selected={selected === 'api-key'}
          >
            {blocked ? undefined : (
              <ApiKeyCard
                check={check}
                rejected={problem === 'api-key'}
                onSaved={() => passed('api-key')}
                onFailed={failed('api-key')}
              />
            )}
          </ConnectionCard>
        </RadioGroup>
        {check.status === 'passed' && check.switched ? (
          <p
            role='status'
            className='mt-4 flex items-center gap-2 text-sm font-medium text-(--success-ink)'
          >
            <CircleCheckIcon className='size-3.5' />
            Switched to your <ConnectionMethodName method={check.method} />. Your tutor uses it from
            its next turn.
          </p>
        ) : null}
        <div className='mt-5 flex items-center justify-between gap-4'>
          <p className='text-xs text-muted-foreground'>{copy.hint}</p>
          {mode === 'first-run' ? (
            <Button
              disabled={blocked || !canContinue(check, selected)}
              onClick={() => setPanel(finishFirstRun)}
            >
              Continue
            </Button>
          ) : null}
        </div>
      </div>
    </section>
  )
}

const COPY: Record<SettingsPanelMode, { title: string; description: string; hint: string }> = {
  'first-run': {
    title: 'Connect Claude',
    description: 'Your tutor runs on Claude. Choose how it signs in.',
    hint: 'You can change this later in Settings (⌘,).',
  },
  settings: {
    title: 'Claude',
    description: 'How your tutor signs in to Claude.',
    hint: 'A change applies once its check passes.',
  },
  reconnect: {
    title: 'Reconnect Claude',
    description:
      'Your tutor stopped mid-conversation. Fix the connection and it picks up where it left off.',
    hint: 'This panel closes once a check passes.',
  },
}

function useCloseOnEscape() {
  const setPanel = useSetSettingsPanel()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // A popup inside the panel that handled Esc has already claimed it.
      if (event.key !== 'Escape' || event.defaultPrevented) return
      setPanel(close)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setPanel])
}
