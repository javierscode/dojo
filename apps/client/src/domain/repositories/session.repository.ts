import { DojoId, QueuedMessageId, type Seq, type SessionId } from '@dojo/api-schema'
import * as Context from 'effect/Context'
import type * as Effect from 'effect/Effect'
import * as Schema from 'effect/Schema'

import type { Transcript } from '@/domain/entities/transcript.entity'
import type { ClaudeCodeUnavailableException } from '@/domain/exceptions/claude-code-unavailable.exception'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import type { MessageAlreadySentException } from '@/domain/exceptions/message-already-sent.exception'
import type { NothingToRetryException } from '@/domain/exceptions/nothing-to-retry.exception'
import type { TutorNotWorkingException } from '@/domain/exceptions/tutor-not-working.exception'
import { Message } from '@/domain/value-objects/message.vo'

export const SendMessageInput = Schema.Struct({ dojoId: DojoId, message: Message })
export type SendMessageInput = typeof SendMessageInput.Type

export const DeleteQueuedMessageInput = Schema.Struct({ dojoId: DojoId, id: QueuedMessageId })
export type DeleteQueuedMessageInput = typeof DeleteQueuedMessageInput.Type

/** A message in the Dojo's transcript as of `seq`, or one waiting for the tutor's turn to end. */
export type SendOutcome =
  | { readonly _tag: 'Sent'; readonly seq: Seq }
  | { readonly _tag: 'Queued'; readonly id: QueuedMessageId }

export class SessionRepository extends Context.Service<
  SessionRepository,
  {
    /** The live session's transcript, or with `sessionId`, that earlier session's. */
    readonly transcript: (
      dojoId: DojoId,
      sessionId?: SessionId,
    ) => Effect.Effect<Transcript, InfrastructureException>
    readonly send: (
      input: SendMessageInput,
    ) => Effect.Effect<SendOutcome, ClaudeCodeUnavailableException | InfrastructureException>
    readonly deleteQueued: (
      input: DeleteQueuedMessageInput,
    ) => Effect.Effect<void, MessageAlreadySentException | InfrastructureException>
    readonly stop: (
      dojoId: DojoId,
    ) => Effect.Effect<void, TutorNotWorkingException | InfrastructureException>
    /** Asks the tutor to continue the turn that failed last. */
    readonly retry: (
      dojoId: DojoId,
    ) => Effect.Effect<
      void,
      ClaudeCodeUnavailableException | NothingToRetryException | InfrastructureException
    >
  }
>()('client/domain/repositories/SessionRepository') {}
