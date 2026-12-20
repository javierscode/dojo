import type { ConnectionMethod, Effort, ModelId } from "@dojo/api-schema";
import { Context, Effect, Layer, type Option, Ref, Stream } from "effect";
import type { ModelInfo } from "../../../domain/entities/model-info.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import {
  type ProviderEvent,
  ProviderRepository,
  type SessionSpec,
  type TutorMessage,
} from "../../../domain/repositories/provider.repository";
import type { ConnectionCheck } from "../../../domain/value-objects/connection-check.vo";
import type { Credentials } from "../../../domain/value-objects/credentials.vo";
import { SessionNativeId } from "../../../domain/value-objects/session-native-id.vo";

export type SessionChange =
  | { readonly _tag: "SetModel"; readonly model: ModelId }
  | { readonly _tag: "SetEffort"; readonly effort: Option.Option<Effort> };

export interface InMemorySession {
  readonly spec: SessionSpec;
  readonly received: ReadonlyArray<TutorMessage>;
  readonly changes: ReadonlyArray<SessionChange>;
  readonly closed: boolean;
}

export class InMemoryProviderStore extends Context.Service<
  InMemoryProviderStore,
  {
    readonly checks: Ref.Ref<ReadonlyArray<Credentials>>;
    readonly answers: Readonly<Record<ConnectionMethod, Ref.Ref<ConnectionCheck>>>;
    /** What listModels gives, whatever the credentials. */
    readonly models: Ref.Ref<ReadonlyArray<ModelInfo>>;
    /** One entry per opened session, in the order they opened. */
    readonly sessions: Effect.Effect<ReadonlyArray<InMemorySession>>;
    /** Queues the events the next session to open will emit. */
    readonly script: (events: ReadonlyArray<ProviderEvent>) => Effect.Effect<void>;
  }
>()("server/infrastructure/repositories/provider/InMemoryProviderStore") {}

interface StoreState {
  readonly scripts: ReadonlyArray<ReadonlyArray<ProviderEvent>>;
  readonly sessions: ReadonlyArray<InMemorySession>;
}

class InMemoryProviderState extends Context.Service<InMemoryProviderState, Ref.Ref<StoreState>>()(
  "server/infrastructure/repositories/provider/InMemoryProviderState",
) {}

const stateLayer = Layer.effect(
  InMemoryProviderState,
  Ref.make<StoreState>({ scripts: [], sessions: [] }),
);

const storeLayer = Layer.effect(
  InMemoryProviderStore,
  Effect.gen(function* () {
    const state = yield* InMemoryProviderState;
    return InMemoryProviderStore.of({
      checks: yield* Ref.make<ReadonlyArray<Credentials>>([]),
      answers: {
        "api-key": yield* Ref.make<ConnectionCheck>("passed"),
        "claude-code": yield* Ref.make<ConnectionCheck>("passed"),
      },
      models: yield* Ref.make<ReadonlyArray<ModelInfo>>([]),
      sessions: Effect.map(Ref.get(state), (current) => current.sessions),
      script: (events) =>
        Ref.update(state, (current) => ({ ...current, scripts: [...current.scripts, events] })),
    });
  }),
);

// The stream stays open after its script, as a live session does until its scope closes.
const open = (state: Ref.Ref<StoreState>, spec: SessionSpec) =>
  Effect.gen(function* () {
    const { index, script } = yield* Ref.modify(state, (current) => {
      const [next = [], ...rest] = current.scripts;
      const index = current.sessions.length;
      const session: InMemorySession = { spec, received: [], changes: [], closed: false };
      return [
        { index, script: next },
        { scripts: rest, sessions: [...current.sessions, session] },
      ];
    });
    const updateSession = (update: (session: InMemorySession) => InMemorySession) =>
      Ref.update(state, (current) => ({
        ...current,
        sessions: current.sessions.map((session, at) => (at === index ? update(session) : session)),
      }));
    yield* Effect.addFinalizer(() => updateSession((session) => ({ ...session, closed: true })));
    const change = (next: SessionChange) =>
      updateSession((session) => ({ ...session, changes: [...session.changes, next] }));
    const started = script.find((event) => event._tag === "SessionStarted");
    return {
      nativeId: Effect.succeed(
        started?.nativeId ?? SessionNativeId.make(`in-memory-session-${index + 1}`),
      ),
      events: Stream.concat(Stream.fromIterable(script), Stream.never),
      send: (message: TutorMessage) =>
        updateSession((session) => ({ ...session, received: [...session.received, message] })),
      setModel: (model: ModelId) => change({ _tag: "SetModel", model }),
      setEffort: (effort: Option.Option<Effort>) => change({ _tag: "SetEffort", effort }),
    };
  });

export const layer = Layer.effect(
  ProviderRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryProviderStore;
    const state = yield* InMemoryProviderState;
    return ProviderRepository.of({
      listModels: () => Ref.get(store.models),
      checkConnection: (credentials) =>
        Ref.update(store.checks, (checks) => [...checks, credentials]).pipe(
          Effect.andThen(Ref.get(store.answers[credentials.method])),
        ),
      open: (spec) => open(state, spec),
    });
  }),
).pipe(Layer.provideMerge(storeLayer), Layer.provide(stateLayer));

export const layerFailing = Layer.succeed(
  ProviderRepository,
  ProviderRepository.of({
    listModels: () => failing,
    checkConnection: () => failing,
    open: () => failing,
  }),
);

const failing = Effect.fail(
  new InfrastructureException({ cause: new Error("The in-memory provider is failing.") }),
);
