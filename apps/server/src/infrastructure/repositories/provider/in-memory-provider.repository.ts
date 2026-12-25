import type { ConnectionMethod, Effort, ModelId } from '@dojo/api-schema'
import {
  type Array,
  type Cause,
  Context,
  Effect,
  Layer,
  Option,
  Queue,
  Ref,
  Stream,
  SubscriptionRef,
} from 'effect'

import { ClaudeCode } from '@/domain/entities/claude-code.entity'
import type { ModelInfo } from '@/domain/entities/model-info.entity'
import { InfrastructureException } from '@/domain/exceptions/infrastructure.exception'
import {
  type ProviderEvent,
  ProviderRepository,
  type SessionSpec,
  type TutorMessage,
} from '@/domain/repositories/provider.repository'
import type { ConnectionCheck } from '@/domain/value-objects/connection-check.vo'
import type { Credentials } from '@/domain/value-objects/credentials.vo'
import { SessionNativeId } from '@/domain/value-objects/session-native-id.vo'

export type SessionChange =
  | { readonly _tag: 'SetModel'; readonly model: ModelId }
  | { readonly _tag: 'SetEffort'; readonly effort: Option.Option<Effort> }

export interface InMemorySession {
  readonly spec: SessionSpec
  readonly received: ReadonlyArray<TutorMessage>
  /** The messages of each send, in order: each send is one turn. */
  readonly sends: ReadonlyArray<Array.NonEmptyReadonlyArray<TutorMessage>>
  readonly changes: ReadonlyArray<SessionChange>
  readonly interrupted: boolean
  readonly closed: boolean
}

export class InMemoryProviderStore extends Context.Service<
  InMemoryProviderStore,
  {
    readonly checks: Ref.Ref<ReadonlyArray<Credentials>>
    readonly answers: Readonly<Record<ConnectionMethod, Ref.Ref<ConnectionCheck>>>
    /** What this Mac's Claude Code is; ready until a test changes it. */
    readonly claudeCode: Ref.Ref<ClaudeCode>
    /** What listModels gives, whatever the credentials. */
    readonly models: Ref.Ref<ReadonlyArray<ModelInfo>>
    /** One entry per opened session, in the order they opened. */
    readonly sessions: Effect.Effect<ReadonlyArray<InMemorySession>>
    /**
     * Waits until the sessions are as `reached` asks, and gives them: the supervisor works on
     * fibers of its own, and the test clock never moves.
     */
    readonly awaitSessions: (
      reached: (sessions: ReadonlyArray<InMemorySession>) => boolean,
    ) => Effect.Effect<ReadonlyArray<InMemorySession>>
    /** Queues the events the next session to open will emit. */
    readonly script: (events: ReadonlyArray<ProviderEvent>) => Effect.Effect<void>
    /** Has the session opened `session`-th, by default the last, emit these events now. */
    readonly emit: (events: ReadonlyArray<ProviderEvent>, session?: number) => Effect.Effect<void>
    /** Leaves every session so far outdated, as when the Claude CLI updates itself. */
    readonly update: Effect.Effect<void>
    /** Ends the last session's events once those it has are read, as a CLI that exits does. */
    readonly end: Effect.Effect<void>
  }
>()('server/infrastructure/repositories/provider/InMemoryProviderStore') {}

interface StoreState {
  readonly scripts: ReadonlyArray<ReadonlyArray<ProviderEvent>>
  readonly sessions: ReadonlyArray<InMemorySession>
  // Each session's pending events, by the session's index.
  readonly outlets: ReadonlyArray<Queue.Queue<ProviderEvent, Cause.Done>>
  // How many of the first sessions opened before the last update.
  readonly outdated: number
}

class InMemoryProviderState extends Context.Service<
  InMemoryProviderState,
  SubscriptionRef.SubscriptionRef<StoreState>
>()('server/infrastructure/repositories/provider/InMemoryProviderState') {}

const stateLayer = Layer.effect(
  InMemoryProviderState,
  SubscriptionRef.make<StoreState>({ scripts: [], sessions: [], outlets: [], outdated: 0 }),
)

const READY = new ClaudeCode({
  status: 'ready',
  installed: Option.some('2.1.100'),
  required: '2.1.100',
})

const storeLayer = Layer.effect(
  InMemoryProviderStore,
  Effect.gen(function* () {
    const state = yield* InMemoryProviderState
    return InMemoryProviderStore.of({
      checks: yield* Ref.make<ReadonlyArray<Credentials>>([]),
      answers: {
        'api-key': yield* Ref.make<ConnectionCheck>('passed'),
        'claude-code': yield* Ref.make<ConnectionCheck>('passed'),
      },
      claudeCode: yield* Ref.make(READY),
      models: yield* Ref.make<ReadonlyArray<ModelInfo>>([]),
      sessions: Effect.map(SubscriptionRef.get(state), (current) => current.sessions),
      awaitSessions: (reached) =>
        SubscriptionRef.changes(state).pipe(
          Stream.map((current) => current.sessions),
          Stream.filter(reached),
          Stream.runHead,
          Effect.map(Option.getOrElse((): ReadonlyArray<InMemorySession> => [])),
        ),
      script: (events) =>
        SubscriptionRef.update(state, (current) => ({
          ...current,
          scripts: [...current.scripts, events],
        })),
      emit: (events, session = -1) =>
        Effect.flatMap(SubscriptionRef.get(state), (current) => {
          const outlet = current.outlets.at(session)
          return outlet === undefined ? Effect.void : Queue.offerAll(outlet, events)
        }),
      update: SubscriptionRef.update(state, (current) => ({
        ...current,
        outdated: current.sessions.length,
      })),
      end: Effect.flatMap(SubscriptionRef.get(state), (current) => {
        const outlet = current.outlets.at(-1)
        return outlet === undefined ? Effect.void : Queue.end(outlet).pipe(Effect.asVoid)
      }),
    })
  }),
)

// The stream stays open after its script, as a live session does until its scope closes.
const open = (state: SubscriptionRef.SubscriptionRef<StoreState>, spec: SessionSpec) =>
  Effect.gen(function* () {
    const outlet = yield* Queue.unbounded<ProviderEvent, Cause.Done>()
    const { index, script } = yield* SubscriptionRef.modify(state, (current) => {
      const [next = [], ...rest] = current.scripts
      const index = current.sessions.length
      const session: InMemorySession = {
        spec,
        received: [],
        sends: [],
        changes: [],
        interrupted: false,
        closed: false,
      }
      return [
        { index, script: next },
        {
          ...current,
          scripts: rest,
          sessions: [...current.sessions, session],
          outlets: [...current.outlets, outlet],
        },
      ]
    })
    yield* Queue.offerAll(outlet, script)
    const updateSession = (update: (session: InMemorySession) => InMemorySession) =>
      SubscriptionRef.update(state, (current) => ({
        ...current,
        sessions: current.sessions.map((session, at) => (at === index ? update(session) : session)),
      }))
    yield* Effect.addFinalizer(() => updateSession((session) => ({ ...session, closed: true })))
    const change = (next: SessionChange) =>
      updateSession((session) => ({ ...session, changes: [...session.changes, next] }))
    const started = script.find((event) => event._tag === 'SessionStarted')
    return {
      nativeId: Effect.succeed(
        started?.nativeId ?? SessionNativeId.make(`in-memory-session-${index + 1}`),
      ),
      events: Stream.fromQueue(outlet),
      send: (messages: Array.NonEmptyReadonlyArray<TutorMessage>) =>
        updateSession((session) => ({
          ...session,
          received: [...session.received, ...messages],
          sends: [...session.sends, messages],
        })),
      setModel: (model: ModelId) => change({ _tag: 'SetModel', model }),
      setEffort: (effort: Option.Option<Effort>) => change({ _tag: 'SetEffort', effort }),
      outdated: Effect.map(SubscriptionRef.get(state), (current) => index < current.outdated),
      // What the session had not emitted yet is cut, as an interrupted turn is.
      interrupt: Queue.clear(outlet).pipe(
        Effect.andThen(updateSession((session) => ({ ...session, interrupted: true }))),
        Effect.andThen(Queue.offer(outlet, { _tag: 'TurnEnded', reason: 'interrupted' })),
        Effect.asVoid,
      ),
    }
  })

export const layer = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryProviderStore
    const state = yield* InMemoryProviderState
    return ProviderRepository.of({
      claudeCode: Ref.get(store.claudeCode),
      listModels: () => Ref.get(store.models),
      checkConnection: (credentials) =>
        Ref.update(store.checks, (checks) => [...checks, credentials]).pipe(
          Effect.andThen(Ref.get(store.answers[credentials.method])),
        ),
      open: (spec) => open(state, spec),
    })
  }),
).pipe(Layer.provideMerge(storeLayer), Layer.provide(stateLayer))

export const layerFailing = Layer.succeed(
  ProviderRepository,
  ProviderRepository.of({
    claudeCode: Effect.succeed(READY),
    listModels: () => failing,
    checkConnection: () => failing,
    open: () => failing,
  }),
)

const failing = Effect.fail(
  new InfrastructureException({ cause: new Error('The in-memory provider is failing.') }),
)
