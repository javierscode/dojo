import type { DojoId, Turn } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

export type GetTranscriptRequest = { readonly dojoId: DojoId };

/** The live session's transcript, with the turn the supervisor holds now. */
export type TranscriptSnapshot = {
  readonly entries: ReadonlyArray<TranscriptEntry>;
  readonly turn: Turn;
};

export const getTranscript = Effect.fn("getTranscript")(function* (request: GetTranscriptRequest) {
  const dojo = yield* requireDojo(request.dojoId);
  const transcripts = yield* TranscriptRepository;
  const supervisor = yield* SessionSupervisor;
  const entries = yield* Option.match(dojo.liveSession, {
    onNone: () => Effect.succeed<ReadonlyArray<TranscriptEntry>>([]),
    onSome: (live) => transcripts.read(dojo.id, live.id),
  });
  return { entries, turn: yield* supervisor.turn(dojo.id) } satisfies TranscriptSnapshot;
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
