import type { DojoId, SessionId, Turn } from "@dojo/api-schema";
import { Effect, Option } from "effect";
import type { TranscriptEntry } from "../../../domain/entities/transcript-entry.entity";
import { DojoRepository } from "../../../domain/repositories/dojo.repository";
import { LessonProgressRepository } from "../../../domain/repositories/lesson-progress.repository";
import { TranscriptRepository } from "../../../domain/repositories/transcript.repository";
import { DojoNotFoundException } from "../../exceptions/dojo/dojo-not-found.exception";
import { SessionNotFoundException } from "../../exceptions/session/session-not-found.exception";
import { SessionSupervisor } from "../../supervisors/session/session.supervisor";

/** Without `sessionId`, the live session. */
export type GetTranscriptRequest = {
  readonly dojoId: DojoId;
  readonly sessionId?: SessionId | undefined;
};

/**
 * A session's transcript, with the turn the supervisor holds now; a closed session is always on
 * the learner's turn.
 */
export type TranscriptSnapshot = {
  readonly entries: ReadonlyArray<TranscriptEntry>;
  readonly turn: Turn;
  readonly closed: boolean;
};

export const getTranscript = Effect.fn("getTranscript")(function* (request: GetTranscriptRequest) {
  const dojo = yield* requireDojo(request.dojoId);
  const transcripts = yield* TranscriptRepository;
  const supervisor = yield* SessionSupervisor;
  const live = Option.map(dojo.liveSession, (session) => session.id);
  const asked = Option.fromUndefinedOr(request.sessionId);
  if (Option.isNone(asked) || (Option.isSome(live) && live.value === asked.value)) {
    const entries = yield* Option.match(live, {
      onNone: () => Effect.succeed<ReadonlyArray<TranscriptEntry>>([]),
      onSome: (id) => transcripts.read(dojo.id, id),
    });
    return {
      entries,
      turn: yield* supervisor.turn(dojo.id),
      closed: false,
    } satisfies TranscriptSnapshot;
  }
  // A session that is no longer live is one that published a lesson.
  const lessons = yield* (yield* LessonProgressRepository).list(dojo.id);
  if (!lessons.some((lesson) => lesson.sessionId === asked.value))
    return yield* new SessionNotFoundException();
  return {
    entries: yield* transcripts.read(dojo.id, asked.value),
    turn: "learner",
    closed: true,
  } satisfies TranscriptSnapshot;
});

const requireDojo = Effect.fn(function* (id: DojoId) {
  const dojos = yield* DojoRepository;
  const dojo = yield* dojos.get(id);
  if (Option.isNone(dojo)) return yield* new DojoNotFoundException();
  return dojo.value;
});
