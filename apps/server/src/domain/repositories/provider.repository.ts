import {
  ActivityStatus,
  type Effort,
  type LessonNumber,
  type ModelId,
  TurnFailure,
} from '@dojo/api-schema'
import {
  type Array,
  Context,
  type Effect,
  type Option,
  Schema,
  type Scope,
  type Stream,
} from 'effect'

import type { ClaudeCode } from '@/domain/entities/claude-code.entity'
import type { ModelInfo } from '@/domain/entities/model-info.entity'
import type { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import type { ConnectionCheck } from '@/domain/value-objects/connection-check.vo'
import type { Credentials } from '@/domain/value-objects/credentials.vo'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'

import type { McpConnection } from './mcp-server.repository'

export interface SessionSpec {
  readonly cwd: string
  readonly credentials: Credentials
  readonly systemPrompt: string
  readonly model: Option.Option<ModelId>
  readonly effort: Option.Option<Effort>
  readonly resume: Option.Option<SessionNativeId>
  /** The app's tools, which the session reaches with its own token. */
  readonly mcp: McpConnection
  /**
   * What breaks the contract of the file the tutor just wrote at `path`, one line per issue, which
   * goes back to the tutor within its turn; empty for a file with no contract.
   */
  readonly validateWrite: (path: string, content: string) => Effect.Effect<ReadonlyArray<string>>
}

export interface TutorMessage {
  readonly text: string
  /** Set on the app's message that the learner finished this lesson, which the chat marks. */
  readonly lessonFinished?: LessonNumber
}

export const SessionStarted = Schema.TaggedStruct('SessionStarted', {
  nativeId: SessionNativeId,
})
export type SessionStarted = typeof SessionStarted.Type

export const TextDelta = Schema.TaggedStruct('TextDelta', { text: Schema.String })
export type TextDelta = typeof TextDelta.Type

export const ToolActivity = Schema.TaggedStruct('ToolActivity', {
  toolUseId: Schema.String,
  tool: Schema.String,
  input: Schema.Record(Schema.String, Schema.Unknown),
  status: ActivityStatus,
  /** The text the tool answered with, once it ended; none for a running tool. */
  result: Schema.optionalKey(Schema.String),
})
export type ToolActivity = typeof ToolActivity.Type

/** `message` is the provider's own words, for the log; `retryAt` is when a usage limit resets. */
export const TurnEnded = Schema.Union([
  Schema.TaggedStruct('TurnEnded', { reason: Schema.Literals(['completed', 'interrupted']) }),
  Schema.TaggedStruct('TurnEnded', {
    reason: Schema.Literal('failed'),
    kind: TurnFailure,
    message: Schema.String,
    retryAt: Schema.Option(Schema.Date),
  }),
])
export type TurnEnded = typeof TurnEnded.Type

/** The content a `Write` to `path` has streamed so far, before the call runs. */
export const FileWriteProgress = Schema.TaggedStruct('FileWriteProgress', {
  toolUseId: Schema.String,
  path: Schema.String,
  content: Schema.String,
})
export type FileWriteProgress = typeof FileWriteProgress.Type

/** A `Write` or `Edit` to `path` succeeded. */
export const FileWritten = Schema.TaggedStruct('FileWritten', { path: Schema.String })
export type FileWritten = typeof FileWritten.Type

/** The session to resume is gone from the provider; the session ends without a turn. */
export const ResumeFailed = Schema.TaggedStruct('ResumeFailed', {})
export type ResumeFailed = typeof ResumeFailed.Type

export const ProviderEvent = Schema.Union([
  SessionStarted,
  TextDelta,
  ToolActivity,
  TurnEnded,
  ResumeFailed,
  FileWriteProgress,
  FileWritten,
])
export type ProviderEvent = typeof ProviderEvent.Type

/** A live session with the provider, alive until the scope it was opened in closes. */
export interface ProviderSession {
  /** Fails when the session ends before the provider names it. */
  readonly nativeId: Effect.Effect<SessionNativeId, InfrastructureException>
  /** Single consumer: every event is delivered once. */
  readonly events: Stream.Stream<ProviderEvent, InfrastructureException>
  /** One call is one turn: the messages reach the provider together, in order. */
  readonly send: (
    messages: Array.NonEmptyReadonlyArray<TutorMessage>,
  ) => Effect.Effect<void, InfrastructureException>
  /** Applies from the tutor's next turn. */
  readonly setModel: (model: ModelId) => Effect.Effect<void, InfrastructureException>
  /** Applies from the tutor's next turn; none goes back to the model's own level. */
  readonly setEffort: (
    effort: Option.Option<Effort>,
  ) => Effect.Effect<void, InfrastructureException>
  /**
   * Whether a session opened now would run on another version of the provider, whose models may
   * differ from this one's under the same id. False when none could open now.
   */
  readonly outdated: Effect.Effect<boolean>
  /** Stops the turn in progress, which then ends with `TurnEnded("interrupted")`. */
  readonly interrupt: Effect.Effect<void, InfrastructureException>
}

export class ProviderRepository extends Context.Service<
  ProviderRepository,
  {
    /** What the rest needs `ready`, except checking an API key. */
    readonly claudeCode: Effect.Effect<ClaudeCode>
    /** The models the credentials can use, in the provider's order. */
    readonly listModels: (
      credentials: Credentials,
    ) => Effect.Effect<ReadonlyArray<ModelInfo>, InfrastructureException>
    readonly checkConnection: (
      credentials: Credentials,
    ) => Effect.Effect<ConnectionCheck, InfrastructureException>
    readonly open: (
      spec: SessionSpec,
    ) => Effect.Effect<ProviderSession, InfrastructureException, Scope.Scope>
  }
>()('server/domain/repositories/ProviderRepository') {}
