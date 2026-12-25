import { Button } from '@dojo/ui/components/button'
import { cn } from '@dojo/ui/lib/utils'
import { CircleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { useClaudeCode } from '@/application/queries/connection/use-claude-code.query'
import type { ClaudeCode } from '@/domain/entities/claude-code.entity'

import { ExternalLink } from './ExternalLink'

export type ClaudeCodeNoticeProps = {
  className?: string
}

/**
 * Why Dojo can't run on this Mac's Claude Code and what to do about it, with "Check again". Shows
 * nothing while it can, or before Dojo knows.
 */
export function ClaudeCodeNotice({ className }: ClaudeCodeNoticeProps) {
  const { data: claudeCode, isFetching, refetch } = useClaudeCode()
  if (claudeCode === undefined || claudeCode.ready) return null
  return (
    <div
      data-slot='claude-code-notice'
      className={cn('rounded-xl bg-destructive/9 px-3.5 py-3 text-[13.5px]', className)}
    >
      <div role='status'>
        <Problem claudeCode={claudeCode} />
      </div>
      <Button
        type='button'
        variant='outline'
        className='mt-2.5'
        disabled={isFetching}
        onClick={() => void refetch()}
      >
        Check again
      </Button>
    </div>
  )
}

function Problem({ claudeCode }: { claudeCode: ClaudeCode }) {
  const { status, installed, required } = claudeCode
  switch (status) {
    case 'ready':
      return null
    case 'missing':
      return (
        <>
          <Headline>Dojo needs Claude Code</Headline>
          <p className='mt-1'>
            Dojo can't find it on this Mac. Both a Claude Code login and an API key need it. To
            install it, open Terminal and run:
          </p>
          <Command>curl -fsSL https://claude.ai/install.sh | bash</Command>
          <p className='mt-1.5'>
            If you already have it, this adds a copy where Dojo looks.{' '}
            <DocsLink section='install-claude-code'>Other ways to install it</DocsLink>
          </p>
        </>
      )
    case 'outdated':
      return (
        <>
          <Headline>Your Claude Code is too old for Dojo</Headline>
          <p className='mt-1'>
            This Mac has version {installed}, and Dojo needs {required} or later. To update it, open
            Terminal and run:
          </p>
          <Command>claude update</Command>
          <p className='mt-1.5'>
            Homebrew and the stable channel run about a week behind. If it's still too old, this
            adds the latest version where Dojo looks and keeps it on the latest channel:
          </p>
          <Command>curl -fsSL https://claude.ai/install.sh | bash -s latest</Command>
          <p className='mt-1.5'>
            <DocsLink section='update-claude-code'>More about updating</DocsLink>
          </p>
        </>
      )
    case 'too-new':
      return (
        <>
          <Headline>Your Claude Code is too new for this Dojo</Headline>
          <p className='mt-1'>
            This Mac has version {installed}, and this Dojo was made for version{' '}
            {required.split('.')[0]}. Update Dojo, then check again.
          </p>
        </>
      )
  }
}

function Headline({ children }: { children: ReactNode }) {
  return (
    <p className='flex items-center gap-2 font-semibold text-(--destructive-ink)'>
      <CircleAlertIcon aria-hidden='true' className='size-4 shrink-0' />
      {children}
    </p>
  )
}

function Command({ children }: { children: string }) {
  return (
    <code className='mt-1.5 block rounded-md bg-muted px-2 py-1.5 font-mono text-[12.5px] break-words select-all'>
      {children}
    </code>
  )
}

function DocsLink({ section, children }: { section: string; children: ReactNode }) {
  return (
    <ExternalLink
      href={`https://code.claude.com/docs/en/setup#${section}`}
      className='font-medium text-primary hover:underline'
    >
      {children}
    </ExternalLink>
  )
}
