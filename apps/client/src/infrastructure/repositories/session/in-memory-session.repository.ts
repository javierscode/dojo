import { type DojoId, Seq } from "@dojo/api-schema";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Ref from "effect/Ref";
import type { Transcript } from "../../../domain/entities/transcript.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import {
  type SendMessageInput,
  SessionRepository,
} from "../../../domain/repositories/session.repository";

/** Main's transcripts as the renderer sees them, and every message sent. */
export class InMemorySessionStore extends Context.Service<
  InMemorySessionStore,
  {
    readonly transcripts: Ref.Ref<ReadonlyMap<DojoId, Transcript>>;
    readonly sent: Ref.Ref<ReadonlyArray<SendMessageInput>>;
  }
>()("client/infrastructure/repositories/session/InMemorySessionStore") {}

const storeLayer = Layer.effect(
  InMemorySessionStore,
  Effect.gen(function* () {
    return InMemorySessionStore.of({
      transcripts: yield* Ref.make<ReadonlyMap<DojoId, Transcript>>(new Map()),
      sent: yield* Ref.make<ReadonlyArray<SendMessageInput>>([]),
    });
  }),
);

export const layer = Layer.effect(
  SessionRepository,
  Effect.gen(function* () {
    const store = yield* InMemorySessionStore;
    const transcript = (dojoId: DojoId) =>
      Effect.flatMap(Ref.get(store.transcripts), (transcripts) => {
        const found = transcripts.get(dojoId);
        return found === undefined ? Effect.fail(unknownDojo()) : Effect.succeed(found);
      });
    return SessionRepository.of({
      transcript,
      // Main answers 409 during the tutor's turn, which the renderer takes as a failure.
      send: (input) =>
        Effect.gen(function* () {
          const before = yield* transcript(input.dojoId);
          if (before.turn === "tutor")
            return yield* new InfrastructureException({
              cause: new Error("The tutor is still working."),
            });
          const after = before
            .apply({
              _tag: "LearnerMessage",
              seq: Seq.make(before.seq + 1),
              text: input.message.map((segment) => segment.text).join(""),
            })
            .apply({ _tag: "TurnChanged", seq: Seq.make(before.seq + 2), turn: "tutor" });
          yield* Ref.update(store.transcripts, (transcripts) =>
            new Map(transcripts).set(input.dojoId, after),
          );
          yield* Ref.update(store.sent, (sent) => [...sent, input]);
          return after.seq;
        }),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

function unknownDojo(): InfrastructureException {
  return new InfrastructureException({ cause: new Error("Main has no such Dojo.") });
}
