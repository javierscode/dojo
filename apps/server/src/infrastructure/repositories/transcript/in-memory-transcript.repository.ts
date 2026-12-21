import type { DojoId, SessionId } from "@dojo/api-schema";
import { Context, Effect, Layer, Ref } from "effect";
import type { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { InfrastructureException } from "../../../domain/exceptions/infrastructure.exception";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";

export type StoredLine = {
  readonly dojoId: DojoId;
  readonly sessionId: SessionId;
  readonly entry: TranscriptEntry;
};

export class InMemoryTranscriptStore extends Context.Service<
  InMemoryTranscriptStore,
  { readonly lines: Ref.Ref<ReadonlyArray<StoredLine>> }
>()("server/infrastructure/repositories/transcript/InMemoryTranscriptStore") {}

const storeLayer = Layer.effect(
  InMemoryTranscriptStore,
  Effect.map(Ref.make<ReadonlyArray<StoredLine>>([]), (lines) =>
    InMemoryTranscriptStore.of({ lines }),
  ),
);

export const layer = Layer.effect(
  TranscriptRepository,
  Effect.gen(function* () {
    const store = yield* InMemoryTranscriptStore;
    return TranscriptRepository.of({
      append: (dojoId, sessionId, entry) =>
        Ref.update(store.lines, (lines) => [...lines, { dojoId, sessionId, entry }]),
      read: (dojoId, sessionId) =>
        Effect.map(Ref.get(store.lines), (lines) =>
          lines.flatMap((line) =>
            line.dojoId === dojoId && line.sessionId === sessionId ? [line.entry] : [],
          ),
        ),
    });
  }),
).pipe(Layer.provideMerge(storeLayer));

export const layerFailing = Layer.succeed(
  TranscriptRepository,
  TranscriptRepository.of({
    append: () => Effect.fail(failure()),
    read: () => Effect.fail(failure()),
  }),
);

function failure(): InfrastructureException {
  return new InfrastructureException({
    cause: new Error("The in-memory transcripts are failing."),
  });
}
