import type { DojoId, Verdict } from '@dojo/api-schema'
import { useNavigate } from '@tanstack/react-router'
import { BookOpenIcon, ClockIcon, LockIcon, TargetIcon } from 'lucide-react'
import { type RefObject, useEffect, useRef, useState } from 'react'

import {
  unsentAnswerKey,
  useUnsentAnswers,
  useUnsentBlockAnswers,
} from '@/application/contexts/lesson/unsent-answers.context'
import { useAnswerBlock } from '@/application/mutations/lesson/use-answer-block.mutation'
import { useAnswerQuiz } from '@/application/mutations/lesson/use-answer-quiz.mutation'
import { useFinishLesson } from '@/application/mutations/lesson/use-finish-lesson.mutation'
import { useRevealSolution } from '@/application/mutations/lesson/use-reveal-solution.mutation'
import { useSaveBlockAnswer } from '@/application/mutations/lesson/use-save-block-answer.mutation'
import { useSaveBlockState } from '@/application/mutations/lesson/use-save-block-state.mutation'
import { useStartNextLesson } from '@/application/mutations/lesson/use-start-next-lesson.mutation'
import { useClaudeCode } from '@/application/queries/connection/use-claude-code.query'
import { useDojo } from '@/application/queries/dojo/use-dojo.query'
import type { CustomBlock, Lesson, LessonBlock } from '@/domain/entities/lesson.entity'
import type { PassageSource } from '@/domain/value-objects/message.vo'
import { AskAboutThis } from '@/ui/components/chat/AskAboutThis'
import { ClaudeCodeNotice } from '@/ui/components/shared/ClaudeCodeNotice'
import { ExternalLink } from '@/ui/components/shared/ExternalLink'

import { BlockFooter } from './BlockFooter'
import { ClosingSection } from './ClosingSection'
import { FinishDialog } from './FinishDialog'
import { holdsAnswer, isAnswered, LessonBlocks, passageBlockOf } from './LessonBlocks'

export type LessonArticleProps = {
  dojoId: DojoId
  lesson: Lesson
}

/**
 * A published lesson: its title, objective and source, then its blocks in order, answerable until
 * the learner finishes it, then the closing section. ⌘↵ asks to finish it. Once the tutor's
 * feedback is in, each block shows its verdict, and "Next lesson" opens the next one; once it has,
 * the closing section keeps what the lesson left behind.
 */
export function LessonArticle({ dojoId, lesson }: LessonArticleProps) {
  const answerQuiz = useAnswerQuiz()
  const pick = lesson.finished
    ? undefined
    : (blockId: string, option: number) => {
        // One pick at a time: which options are left depends on main's correction of the last.
        if (!answerQuiz.isPending)
          answerQuiz.mutate({ dojoId, number: lesson.number, blockId, option })
      }
  const answerBlock = useAnswerBlock()
  const revealSolution = useRevealSolution()
  const answer = lesson.finished
    ? undefined
    : (blockId: string, text: string) =>
        answerBlock.mutateAsync({ dojoId, number: lesson.number, blockId, text })
  const reveal = lesson.finished
    ? undefined
    : (blockId: string) => revealSolution.mutate({ dojoId, number: lesson.number, blockId })
  const unsent = useUnsentAnswers((unsent) => unsent)
  const unsavedOf = (blockId: string) =>
    unsent.get(unsentAnswerKey({ dojoId, number: lesson.number, blockId }))?.text
  const article = useRef<HTMLElement>(null)
  const saveBlockAnswer = useSaveBlockAnswer()
  const saveBlockState = useSaveBlockState()
  const blockAnswer = lesson.finished
    ? undefined
    : (blockId: string, value: CustomBlock['value']) =>
        saveBlockAnswer.mutateAsync({ dojoId, number: lesson.number, blockId, value })
  const unsentBlocks = useUnsentBlockAnswers((unsent) => unsent)
  const unsavedBlockAnswerOf = (blockId: string) => {
    const answer = unsentBlocks.get(unsentAnswerKey({ dojoId, number: lesson.number, blockId }))
    return answer === undefined ? undefined : { value: answer.value }
  }
  // A block keeps its UI state once the lesson is finished, as a figure stays live.
  const blockState = (blockId: string, value: CustomBlock['state']) =>
    saveBlockState.mutate({ dojoId, number: lesson.number, blockId, value })
  useQuizKeys(lesson, pick, article)
  const finishLesson = useFinishLesson()
  const [confirming, setConfirming] = useState(false)
  // A finish on its way already counts, so it can't be asked for twice.
  const askToFinish =
    lesson.finished || finishLesson.isPending ? undefined : () => setConfirming(true)
  useFinishKey(askToFinish)
  const answerHolding = lesson.blocks.filter(holdsAnswer)
  const answered = answerHolding.filter(isAnswered).length
  const { data: dojo } = useDojo(dojoId)
  const { feedback } = lesson
  const verdicts = feedback === null ? [] : answerHolding.flatMap(verdictOf(feedback))
  const footerOf = (blockId: string) => {
    if (feedback === null) return lesson.finished ? <BlockFooter status='waiting' /> : undefined
    const item = feedback[blockId]
    if (item !== undefined) return <BlockFooter status={item.verdict} comment={item.comment} />
    return verdicts.some((entry) => entry.blockId === blockId) ? (
      <BlockFooter status='blank' />
    ) : undefined
  }
  const startNextLesson = useStartNextLesson()
  const navigate = useNavigate()
  const withoutClaudeCode = useClaudeCode().data?.ready === false
  const startNext = startNextLesson.isPending
    ? undefined
    : () =>
        startNextLesson.mutate(
          { dojoId },
          {
            onSuccess: (number) =>
              navigate({
                to: '/dojos/$dojoId/lessons/$number/',
                params: { dojoId, number: String(number) },
              }),
          },
        )
  const sourceOf = (blockId: string | null): PassageSource => ({
    _tag: 'LessonBlock',
    lesson: lesson.number,
    ...passageBlockOf(lesson.blocks, blockId),
  })
  const scrollTo = (blockId: string) => {
    const block = blockElement(article.current, blockId)
    if (block !== null) scrollToBlock(block)
  }
  return (
    <article ref={article} className='mx-auto max-w-[calc(68ch+152px)] px-19 pt-4 pb-32'>
      <header className='mb-10'>
        <p
          data-slot='lesson-label'
          className='mb-2 flex items-center gap-2 text-sm text-muted-foreground'
        >
          Lesson {lesson.number}
          {lesson.finished ? (
            <span className='inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs'>
              <LockIcon aria-hidden='true' className='size-3' />
              Finished
            </span>
          ) : null}
        </p>
        <h1 className='mb-3 text-[30px] leading-tight font-bold tracking-tight'>{lesson.title}</h1>
        <p className='mb-4 flex items-start gap-2 font-serif text-lg text-muted-foreground'>
          <TargetIcon aria-hidden='true' className='mt-1.5 size-4 flex-none' />
          <span>{lesson.objective}</span>
        </p>
        <div className='flex flex-wrap gap-2 text-xs'>
          <span className='inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-muted-foreground'>
            <ClockIcon aria-hidden='true' className='size-3.5' />
            {lesson.duration} min
          </span>
          <ExternalLink
            href={lesson.primarySource.url}
            className='inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 hover:bg-accent'
          >
            <BookOpenIcon aria-hidden='true' className='size-3.5' />
            {lesson.primarySource.title}
          </ExternalLink>
        </div>
      </header>
      <LessonBlocks
        dojoId={dojoId}
        lesson={lesson.number}
        blocks={lesson.blocks}
        onPick={pick}
        onAnswer={answer}
        onReveal={reveal}
        unsavedOf={unsavedOf}
        finished={lesson.finished}
        onBlockAnswer={blockAnswer}
        unsavedBlockAnswerOf={unsavedBlockAnswerOf}
        onBlockState={blockState}
        footerOf={footerOf}
      />
      {lesson.closed ? (
        <ClosingSection
          stage='finished'
          dojoId={dojoId}
          number={lesson.number}
          finishedAt={lesson.finishedAt}
          summary={lesson.summary}
          addedRecords={lesson.addedRecords.length}
          verdicts={verdicts}
          onSelect={scrollTo}
        />
      ) : feedback !== null ? (
        <ClosingSection
          stage='ready'
          verdicts={verdicts}
          onSelect={scrollTo}
          tutorWorking={dojo?.turn !== 'learner'}
          onNext={startNext}
        />
      ) : askToFinish === undefined ? (
        <ClosingSection stage='reviewing' />
      ) : (
        <ClosingSection
          stage='studying'
          number={lesson.number}
          answered={answered}
          total={answerHolding.length}
          notFinished={finishLesson.isError && !withoutClaudeCode}
          onFinish={askToFinish}
        />
      )}
      {/* The chat says it too, but it may be hidden. */}
      {finishLesson.isError || startNextLesson.isError ? (
        <ClaudeCodeNotice className='mt-4' />
      ) : null}
      <AskAboutThis within={article} sourceOf={sourceOf} />
      <FinishDialog
        open={confirming && !lesson.finished}
        onOpenChange={setConfirming}
        number={lesson.number}
        blank={answerHolding.length - answered}
        onConfirm={() => {
          setConfirming(false)
          finishLesson.mutate({ dojoId, number: lesson.number })
        }}
      />
    </article>
  )
}

// A block's verdict: the tutor's, or blank when it gave none on a block left unanswered. An
// answered block the tutor said nothing about has none.
function verdictOf(feedback: NonNullable<Lesson['feedback']>) {
  return (block: LessonBlock): ReadonlyArray<{ blockId: string; verdict: Verdict | 'blank' }> => {
    if (!('id' in block)) return []
    const item = feedback[block.id]
    if (item !== undefined) return [{ blockId: block.id, verdict: item.verdict }]
    return isAnswered(block) ? [] : [{ blockId: block.id, verdict: 'blank' }]
  }
}

// ⌘↵ asks to finish, unless a field such as the composer already took the key.
function useFinishKey(askToFinish: (() => void) | undefined) {
  useEffect(() => {
    if (askToFinish === undefined) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' || !event.metaKey || event.ctrlKey || event.altKey) return
      if (event.shiftKey || event.isComposing || event.defaultPrevented) return
      if (inDialog(event.target)) return
      event.preventDefault()
      askToFinish()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [askToFinish])
}

// 1 to 9 pick that option of the first quiz still open, unless the learner is typing or a dialog
// is open over the lesson. The digit is read from the key's position too, as AZERTY types "&" there.
// A pick can't be undone, so a quiz off screen is only scrolled into view: the learner picks once
// they see it.
function useQuizKeys(
  lesson: Lesson,
  pick: ((blockId: string, option: number) => void) | undefined,
  article: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    if (pick === undefined) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const digit = digitOf(event)
      if (digit === null || isTextField(event.target) || inDialog(event.target)) return
      const quiz = lesson.blocks.find((block) => block._tag === 'Quiz' && block.reveal === null)
      if (quiz?._tag !== 'Quiz') return
      const option = digit - 1
      if (option >= quiz.options.length || quiz.picks.includes(option)) return
      event.preventDefault()
      const block = blockElement(article.current, quiz.id)
      if (block !== null && !onScreen(block)) return scrollToBlock(block)
      pick(quiz.id, option)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [lesson, pick, article])
}

function blockElement(article: HTMLElement | null, blockId: string): Element | null {
  return article?.querySelector(`[data-block-id="${CSS.escape(blockId)}"]`) ?? null
}

function scrollToBlock(block: Element) {
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true
  block.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
}

function onScreen(block: Element): boolean {
  const { top, bottom } = block.getBoundingClientRect()
  return bottom >= 0 && top <= window.innerHeight
}

// A dialog over the lesson, such as the Dojo switcher's menu or "Finish lesson?", owns the keys
// pressed in it.
function inDialog(target: EventTarget | null): boolean {
  return (
    target instanceof Element && target.closest('[role="dialog"], [role="alertdialog"]') !== null
  )
}

function digitOf(event: KeyboardEvent): number | null {
  if (/^[1-9]$/.test(event.key)) return Number(event.key)
  const position = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)
  return position === null ? null : Number(position[1])
}

function isTextField(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest(
        "input, textarea, select, [contenteditable]:not([contenteditable='false'])",
      ) !== null)
  )
}
