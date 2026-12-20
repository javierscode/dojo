import type { DojoId, DojoTopic, Turn } from "@dojo/api-schema";
import { Context, DateTime, Effect, Exit, Layer, Option, Ref, Scope } from "effect";
import { type Dojo, LiveSession } from "../../../domain/entities/dojo.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { ConnectionRepository } from "../../../domain/repositories/connection.repository";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import {
  type ProviderSession,
  ProviderRepository,
} from "../../../domain/repositories/provider.repository";
import { SessionId } from "../../../domain/value-objects/session-id.vo";
import teachPrompt from "./teach.prompt.md?raw";

/** Owns each Dojo's live session, which outlives the request that opened it. */
export class SessionSupervisor extends Context.Service<
  SessionSupervisor,
  {
    /** Opens the Dojo's first session and sends the kickoff. */
    readonly start: (dojo: Dojo) => Effect.Effect<void, InfrastructureException>;
    /** The learner's, unless the Dojo has a live session whose tutor is working. */
    readonly turn: (id: DojoId) => Effect.Effect<Turn>;
  }
>()("server/application/supervisors/session/SessionSupervisor") {}

interface Live {
  readonly session: ProviderSession;
  readonly scope: Scope.Closeable;
  readonly turn: Turn;
}

export const layer = Layer.effect(
  SessionSupervisor,
  Effect.gen(function* () {
    const provider = yield* ProviderRepository;
    const dojos = yield* DojoRepository;
    const connections = yield* ConnectionRepository;
    const lives = yield* Ref.make<ReadonlyMap<DojoId, Live>>(new Map());

    yield* Effect.addFinalizer(() =>
      Effect.flatMap(Ref.get(lives), (current) =>
        Effect.forEach(current.values(), (live) => Scope.close(live.scope, Exit.void), {
          discard: true,
        }),
      ),
    );

    const start = Effect.fn("SessionSupervisor.start")(function* (dojo: Dojo) {
      const connection = yield* connections.get;
      const credentials = yield* Effect.fromOption(connection.credentials).pipe(
        Effect.mapError(
          () => new InfrastructureException({ cause: new Error("No connection is in use.") }),
        ),
      );
      const today = yield* DateTime.now;
      // The session lives in a scope of its own, so it outlives the request that opened it.
      const scope = yield* Scope.make();
      yield* Effect.gen(function* () {
        const session = yield* provider
          .open({
            cwd: dojos.folder(dojo.id),
            credentials,
            systemPrompt: teachPrompt,
            model: Option.none(),
            effort: Option.none(),
            resume: Option.none(),
          })
          .pipe(Scope.provide(scope));
        yield* dojos.save(
          dojo.withLiveSession(
            new LiveSession({ id: SessionId.make(crypto.randomUUID()), nativeId: Option.none() }),
          ),
        );
        yield* session.send({ text: kickoff(today, dojo.topic) });
        yield* Ref.update(lives, (current) =>
          new Map(current).set(dojo.id, { session, scope, turn: "tutor" }),
        );
      }).pipe(Effect.onError((cause) => Scope.close(scope, Exit.failCause(cause))));
    });

    return SessionSupervisor.of({
      start,
      turn: (id) => Effect.map(Ref.get(lives), (current) => current.get(id)?.turn ?? "learner"),
    });
  }),
);

function kickoff(now: DateTime.Utc, topic: DojoTopic): string {
  const today = DateTime.formatIsoDate(DateTime.setZone(now, DateTime.zoneMakeLocal()));
  return [
    `Today is ${today}. This is the learner's first session, so there are no earlier lessons.`,
    `The learner wants to learn: ${topic}`,
  ].join("\n");
}
