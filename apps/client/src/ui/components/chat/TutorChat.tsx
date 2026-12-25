import type { DojoId, SessionId } from '@dojo/api-schema'
import { cn } from '@dojo/ui/lib/utils'
import { useNavigate } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useChatColumn } from '@/application/contexts/chat/chat-column.context'
import {
  usePendingPassages,
  useSetPendingPassages,
} from '@/application/contexts/chat/pending-passages.context'
import { useMissionArrival } from '@/application/contexts/dojo/mission-arrival.context'
import { useUnsentMessages } from '@/application/contexts/dojo/unsent-messages.context'
import {
  useSetSettingsPanel,
  useSettingsPanel,
} from '@/application/contexts/settings/settings-panel.context'
import { useOpenComposer } from '@/application/hooks/chat/use-open-composer.hook'
import { useSetModelAndEffort } from '@/application/mutations/dojo/use-set-model-and-effort.mutation'
import { useDeleteQueuedMessage } from '@/application/mutations/session/use-delete-queued-message.mutation'
import { useRetryTurn } from '@/application/mutations/session/use-retry-turn.mutation'
import { useSendMessage } from '@/application/mutations/session/use-send-message.mutation'
import { useStopTurn } from '@/application/mutations/session/use-stop-turn.mutation'
import { useClaudeCode } from '@/application/queries/connection/use-claude-code.query'
import { useConnection } from '@/application/queries/connection/use-connection.query'
import { useModels } from '@/application/queries/connection/use-models.query'
import { useTranscript } from '@/application/queries/session/use-transcript.query'
import type { Dojo } from '@/domain/entities/dojo.entity'
import type { PreviousSession } from '@/domain/entities/transcript.entity'
import { inserted, removed, sent } from '@/domain/states/pending-passages.state'
import { open } from '@/domain/states/settings-panel.state'
import { DojoStatus } from '@/ui/components/dojo/DojoStatus'
import { ClaudeCodeNotice } from '@/ui/components/shared/ClaudeCodeNotice'
import { isShortcut } from '@/ui/lib/shortcut'

import { ChatThread } from './ChatThread'
import { ClosedConversationBar } from './ClosedConversationBar'
import { Composer } from './Composer'
import { EmptyChatHint } from './EmptyChatHint'
import { ModelChip } from './ModelChip'

/** A finished lesson's session, shown read-only while a later lesson's is live. */
export type ClosedSession = {
  sessionId: SessionId
  /** The lesson whose session is live. */
  liveNumber: number
  onBack: () => void
}

export type TutorChatProps = {
  dojo: Dojo
  /**
   * The interview fills the centre at reading width until the mission is saved; then the chat
   * column.
   */
  placement: 'centre' | 'column'
  /** Slides the interview out of the centre as the mission moves it aside. */
  leaving?: boolean
  /** Shows that session instead of the live one, with the closed bar in place of the composer. */
  closed?: ClosedSession | null
}

/** The conversation with the tutor, with its composer. */
export function TutorChat({ dojo, placement, leaving = false, closed = null }: TutorChatProps) {
  const { data: live } = useTranscript(dojo.id)
  const { data: earlier } = useTranscript(dojo.id, closed?.sessionId)
  const transcript = closed === null ? live : earlier
  const previousMessages = useMessageCount(dojo.id, live?.previous ?? null)
  const sendMessage = useSendMessage()
  const { data: models = [] } = useModels()
  const setModelAndEffort = useSetModelAndEffort()
  const deleteQueued = useDeleteQueuedMessage()
  const stopTurn = useStopTurn()
  const retryTurn = useRetryTurn()
  // The list can be refetched behind a pushed TurnChanged; the transcript holds the newer turn.
  const turn = live?.turn ?? dojo.turn
  const inUse = useConnection().data?.inUse ?? null
  const withoutClaudeCode = useClaudeCode().data?.ready === false
  const settingsOpen = useSettingsPanel((panel) => panel.status === 'open')
  const reconnect = useReconnect()
  const authFailureAt = live?.authFailureAt ?? null
  const blocked = authFailureAt !== null && authFailureAt !== reconnect.reconnectedAt
  const centre = placement === 'centre'
  // The thread slides into the column as the mission moves the interview aside.
  const arriving = useMissionArrival((arrival) => arrival === dojo.id) && !centre
  const unsent = useUnsentMessages((unsent) => unsent)
  // Counts the messages given back to the composer, which reads its text only as it mounts.
  const [givenBack, setGivenBack] = useState(0)
  const asked = usePendingPassages((pending) =>
    pending.filter((passage) => passage.status === 'asked'),
  )
  const setPending = useSetPendingPassages()
  const summons = useChatColumn((column) => column.summons)
  useOpenComposerShortcut()
  const thread = usePinnedToBottom(transcript, closed?.sessionId ?? 'live')
  const navigate = useNavigate()
  return (
    <div
      data-leaving={leaving ? '' : undefined}
      className={cn(
        'grid h-full',
        centre ? 'grid-rows-[auto_minmax(0,1fr)_auto]' : 'grid-rows-[minmax(0,1fr)_auto]',
        leaving &&
          'animate-out duration-180 ease-in fill-mode-forwards fade-out slide-out-to-right-16',
      )}
    >
      {/* In the column, the chat's bar in the shell holds this row. */}
      {centre ? (
        <div className='mx-auto flex w-full max-w-[68ch] px-6 pt-2'>
          <DojoStatus phase={dojo.phase} turn={turn} />
        </div>
      ) : null}
      <div ref={thread.ref} data-slot='thread-scroll' className='overflow-auto'>
        <div
          className={cn(
            centre ? 'mx-auto max-w-[68ch] px-6 pt-6 pb-10' : 'px-4 pt-3 pb-6 text-sm',
            arriving &&
              'animate-in delay-80 duration-280 ease-out fill-mode-backwards fade-in slide-in-from-left-6',
          )}
        >
          {transcript === undefined ? null : closed !== null ? (
            <ChatThread transcript={transcript} />
          ) : (
            <ChatThread
              transcript={transcript}
              onDeleteQueued={(id) => deleteQueued.mutate({ dojoId: dojo.id, id })}
              onRetry={() => retryTurn.mutate(dojo.id)}
              inUse={inUse}
              reconnectedAt={reconnect.reconnectedAt}
              onReconnect={() => reconnect.start(authFailureAt)}
              previousMessages={previousMessages}
              onOpenPrevious={(lesson) =>
                void navigate({
                  to: '/dojos/$dojoId/lessons/$number/',
                  params: { dojoId: dojo.id, number: String(lesson) },
                })
              }
            />
          )}
          {!centre &&
          closed === null &&
          transcript !== undefined &&
          !transcript.learnerHasWritten ? (
            <EmptyChatHint />
          ) : null}
        </div>
      </div>
      <div className={cn(centre ? 'mx-auto w-full max-w-[68ch] px-6 pb-5' : 'p-3 pt-1')}>
        {closed !== null ? (
          <ClosedConversationBar
            liveNumber={closed.liveNumber}
            turn={turn}
            onBack={closed.onBack}
          />
        ) : (
          <>
            {/* An open Settings panel says it too. */}
            {settingsOpen ? null : <ClaudeCodeNotice className='mb-3' />}
            <Composer
              // Each Dojo opens its own unsent text.
              key={`${dojo.id}/${givenBack}`}
              label='Message your tutor'
              placeholder={
                withoutClaudeCode
                  ? 'Get Claude Code ready to keep talking'
                  : blocked
                    ? 'Reconnect to keep talking'
                    : 'Answer your tutor…'
              }
              canSend={!sendMessage.isPending}
              working={turn === 'tutor'}
              disabled={blocked || withoutClaudeCode}
              initialMessage={unsent.get(dojo.id) ?? []}
              onChange={(message) => unsent.set(dojo.id, message)}
              passages={asked}
              onPassageInserted={(id) => setPending(inserted(id))}
              onPassagesRemoved={(ids) => setPending(removed(ids))}
              onSend={(message) => {
                thread.pin()
                setPending(sent)
                sendMessage.mutate(
                  { dojoId: dojo.id, message },
                  {
                    onError: (error) => {
                      if (error._tag !== 'ClaudeCodeUnavailableException') return
                      unsent.set(dojo.id, [...message, ...(unsent.get(dojo.id) ?? [])])
                      setGivenBack((count) => count + 1)
                    },
                  },
                )
              }}
              onStop={() => stopTurn.mutate(dojo.id)}
              focusRequest={summons}
              chip={
                <ModelChip
                  models={models}
                  model={dojo.model}
                  effort={dojo.effort}
                  working={turn === 'tutor'}
                  onChange={(choice) => setModelAndEffort.mutate({ dojoId: dojo.id, ...choice })}
                />
              }
            />
          </>
        )}
      </div>
    </div>
  )
}

// ⌘L with nothing selected to ask about, which AskAboutThis claims first, opens the composer.
function useOpenComposerShortcut() {
  const openComposer = useOpenComposer()
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !event.metaKey || event.ctrlKey || event.altKey) return
      if (!isShortcut(event, 'l')) return
      event.preventDefault()
      openComposer()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })
}

// Counted from the transcript the lesson's closed view opens, so opening it reads nothing again.
function useMessageCount(dojoId: DojoId, previous: PreviousSession | null): number | null {
  const { data } = useTranscript(dojoId, previous?.sessionId)
  if (previous === null || data === undefined) return null
  return data.items.filter((item) => item.kind === 'message').length
}

// Only a passing check takes the panel out of reconnect, so once it closes, the failure the
// learner reconnected from no longer blocks them.
function useReconnect() {
  const setPanel = useSetSettingsPanel()
  const reconnecting = useSettingsPanel(
    (panel) => panel.status === 'open' && panel.mode === 'reconnect',
  )
  const [from, setFrom] = useState<number | null>(null)
  return {
    reconnectedAt: reconnecting ? null : from,
    start: (failureAt: number | null) => {
      setFrom(failureAt)
      setPanel(open('reconnect'))
    },
  }
}

// Closer to the bottom than this, the learner is still following the conversation rather than
// reading back.
const FOLLOWING_WITHIN_PX = 48

// Keeps the thread at its newest item while the learner follows it, and leaves them where they
// are once they scroll up; another session opens at its end. Jumps rather than scrolls smoothly,
// so reduced motion needs no case.
function usePinnedToBottom(content: unknown, session: string) {
  const ref = useRef<HTMLDivElement>(null)
  // Only the learner's scrolling unpins: content growing below them does not fire a scroll.
  const pinned = useRef(true)
  const shown = useRef(session)

  useLayoutEffect(() => {
    if (shown.current !== session) {
      shown.current = session
      pinned.current = true
    }
    if (pinned.current && ref.current !== null) toBottom(ref.current)
  }, [content, session])

  useEffect(() => {
    const scroll = ref.current
    if (scroll === null) return
    const onScroll = () => {
      pinned.current =
        scroll.scrollHeight - scroll.clientHeight - scroll.scrollTop <= FOLLOWING_WITHIN_PX
    }
    // The composer growing, the column showing again or text rewrapping changes the heights
    // without a new item.
    const resized = new ResizeObserver(() => {
      if (pinned.current) toBottom(scroll)
    })
    scroll.addEventListener('scroll', onScroll, { passive: true })
    resized.observe(scroll)
    if (scroll.firstElementChild !== null) resized.observe(scroll.firstElementChild)
    return () => {
      scroll.removeEventListener('scroll', onScroll)
      resized.disconnect()
    }
  }, [])

  return {
    ref,
    pin: () => {
      pinned.current = true
      if (ref.current !== null) toBottom(ref.current)
    },
  }
}

function toBottom(scroll: HTMLElement) {
  scroll.scrollTop = scroll.scrollHeight
}
